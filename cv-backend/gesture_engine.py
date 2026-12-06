"""FlameFlick gesture engine.

Pure, camera-independent logic for turning MediaPipe hand landmarks into
kiosk actions. Keeping this separate from the capture loop means it can be
unit-tested with synthetic landmarks (see tests/test_gesture_engine.py).

Landmark indices follow MediaPipe Hands (21 points):
    0 wrist | 1-4 thumb (CMC, MCP, IP, TIP) | 5-8 index | 9-12 middle
    13-16 ring | 17-20 pinky
"""

from __future__ import annotations

import math
import time
from dataclasses import dataclass, field
from collections import deque
from typing import Deque, Dict, List, Optional, Sequence, Tuple

Point = Tuple[float, float]

# ── Gesture → action mapping ──────────────────────────────────────────────
# The frontend (platform/frontend/lib/gestures.ts) mirrors this table.
ACTIONS: Dict[int, str] = {
    0: "CANCEL",   # fist          → cancel / close the open panel
    1: "PREV",     # one finger    → previous item / scroll up
    2: "NEXT",     # two fingers   → next item / scroll down
    3: "SELECT",   # three fingers → select / add to cart
    4: "BACK",     # four fingers  → remove item / go back
    5: "CONFIRM",  # open palm     → confirm / proceed to checkout
}

FINGER_TIPS = (8, 12, 16, 20)
FINGER_PIPS = (6, 10, 14, 18)


def _dist(a: Point, b: Point) -> float:
    return math.hypot(a[0] - b[0], a[1] - b[1])


def finger_scores(landmarks: Sequence[Point]) -> Optional[List[float]]:
    """Per-finger "extension scores" for thumb, index, middle, ring, pinky.

    A score above 1.0 means the finger counts as extended. Distances from the
    wrist are used rather than raw y-coordinates, so this works for both left
    and right hands and tolerates moderate hand rotation. Returns None for
    invalid input.
    """
    if landmarks is None or len(landmarks) != 21:
        return None

    wrist = landmarks[0]
    palm_size = _dist(wrist, landmarks[9])  # wrist → middle-finger MCP
    if palm_size <= 1e-6:
        return None

    # Thumb: extended when its tip sits well away from the palm (index MCP)
    # AND farther from the pinky base than the thumb's IP joint. This is
    # handedness-independent, unlike the classic "tip.x > ip.x" check that
    # only works for one hand. Both conditions must hold, so take the minimum.
    thumb_tip, thumb_ip = landmarks[4], landmarks[3]
    index_mcp, pinky_mcp = landmarks[5], landmarks[17]
    away = _dist(thumb_tip, index_mcp) / (palm_size * 0.55)
    ip_to_pinky = _dist(thumb_ip, pinky_mcp)
    spread = _dist(thumb_tip, pinky_mcp) / ip_to_pinky if ip_to_pinky > 1e-6 else 0.0
    scores = [min(away, spread)]

    # Four fingers: extended when the tip is clearly (10%) farther from the
    # wrist than the PIP joint.
    for tip, pip in zip(FINGER_TIPS, FINGER_PIPS):
        pip_dist = _dist(wrist, landmarks[pip]) * 1.1
        scores.append(_dist(wrist, landmarks[tip]) / pip_dist if pip_dist > 1e-6 else 0.0)
    return scores


def count_fingers(landmarks: Sequence[Point]) -> Optional[int]:
    """Return how many fingers are extended (0-5), or None if input is invalid.

    Stateless; for a live camera use FingerCounter, which adds hysteresis.
    """
    scores = finger_scores(landmarks)
    if scores is None:
        return None
    return sum(1 for s in scores if s > 1.0)


class FingerCounter:
    """Stateful finger counter with per-finger hysteresis.

    A finger whose score hovers around the threshold (for example a ring finger
    half-raised while showing three fingers) would otherwise flip between
    extended and folded from frame to frame, making the count flicker (3, 2,
    3...). With hysteresis a folded finger must rise above 1 + margin to count
    as extended, and an extended finger must drop below 1 - margin to count as
    folded again.
    """

    def __init__(self, margin: float = 0.08):
        self.margin = max(0.0, margin)
        self._state: Optional[List[bool]] = None

    def reset(self) -> None:
        self._state = None

    @property
    def states(self) -> Optional[List[bool]]:
        """Last per-finger states (thumb, index, middle, ring, pinky), or None without a hand."""
        return list(self._state) if self._state is not None else None

    def update(self, landmarks: Optional[Sequence[Point]]) -> Optional[int]:
        scores = finger_scores(landmarks) if landmarks is not None else None
        if scores is None:
            self.reset()
            return None
        if self._state is None:
            self._state = [s > 1.0 for s in scores]
        else:
            self._state = [
                (s > 1.0 - self.margin) if was_up else (s > 1.0 + self.margin)
                for s, was_up in zip(scores, self._state)
            ]
        return sum(self._state)


def action_for(count: Optional[int]) -> Optional[str]:
    return ACTIONS.get(count) if count is not None else None


@dataclass
class DebounceConfig:
    """Tuning knobs for gesture stability. All values are configurable via CLI/env."""

    stable_frames: int = 6          # consecutive identical frames before firing
    cooldown_s: float = 0.7         # minimum gap between any two events
    repeat_s: float = 1.6           # re-fire interval while the same gesture is held (0 = never)
    confirm_hold_s: float = 0.9     # CONFIRM needs a longer, deliberate hold (open palm is a resting pose)


@dataclass
class GestureDebouncer:
    """Turns a noisy per-frame finger count into discrete, deliberate events.

    Rules:
      * a count must be seen for `stable_frames` consecutive frames;
      * CONFIRM must additionally be held for `confirm_hold_s` seconds;
      * after an event, the same gesture only repeats every `repeat_s` while held;
      * nothing fires within `cooldown_s` of the previous event;
      * losing the hand (None) resets everything, so re-raising a hand is a new gesture.
    """

    config: DebounceConfig = field(default_factory=DebounceConfig)
    _candidate: Optional[int] = None
    _streak: int = 0
    _candidate_since: float = 0.0
    _last_fired: Optional[int] = None
    _last_fire_time: float = -1e9

    def reset(self) -> None:
        self._candidate = None
        self._streak = 0
        self._last_fired = None

    def update(self, count: Optional[int], now: Optional[float] = None) -> Optional[int]:
        """Feed one frame's finger count. Returns the count to emit, or None."""
        now = time.monotonic() if now is None else now

        if count is None or count not in ACTIONS:
            self.reset()
            return None

        if count != self._candidate:
            self._candidate = count
            self._streak = 1
            self._candidate_since = now
            # A different gesture "releases" the previous one.
            if count != self._last_fired:
                self._last_fired = None
            return None

        self._streak += 1
        cfg = self.config
        if self._streak < cfg.stable_frames:
            return None
        if ACTIONS[count] == "CONFIRM" and now - self._candidate_since < cfg.confirm_hold_s:
            return None
        if now - self._last_fire_time < cfg.cooldown_s:
            return None
        if self._last_fired == count:
            if cfg.repeat_s <= 0 or now - self._last_fire_time < cfg.repeat_s:
                return None

        self._last_fired = count
        self._last_fire_time = now
        return count


# ── Pointer mode: palm-tracking cursor, fist to click ──────────────────────
class OneEuroFilter:
    """One Euro filter (Casiez et al., 2012): smooths jitter when the hand is
    still, but follows quickly when it moves, which a plain moving average can't."""

    def __init__(self, min_cutoff: float = 1.5, beta: float = 0.8, d_cutoff: float = 1.0):
        self.min_cutoff, self.beta, self.d_cutoff = min_cutoff, beta, d_cutoff
        self._x: Optional[float] = None
        self._dx = 0.0
        self._t: Optional[float] = None

    @staticmethod
    def _alpha(cutoff: float, dt: float) -> float:
        tau = 1.0 / (2 * math.pi * cutoff)
        return 1.0 / (1.0 + tau / dt)

    def reset(self) -> None:
        self._x, self._dx, self._t = None, 0.0, None

    def __call__(self, x: float, t: float) -> float:
        if self._x is None or self._t is None or t <= self._t:
            self._x, self._t = x, t
            return x
        dt = t - self._t
        dx = (x - self._x) / dt
        a_d = self._alpha(self.d_cutoff, dt)
        self._dx = a_d * dx + (1 - a_d) * self._dx
        cutoff = self.min_cutoff + self.beta * abs(self._dx)
        a = self._alpha(cutoff, dt)
        self._x = a * x + (1 - a) * self._x
        self._t = t
        return self._x


@dataclass
class PointerConfig:
    # Part of the camera image (normalised x0, y0, x1, y1) that maps to the whole
    # screen, so the cursor can reach the screen edges without the hand leaving view.
    region: Tuple[float, float, float, float] = (0.2, 0.15, 0.8, 0.7)
    # How far outside the region (as a fraction of it) the palm may go and still count as
    # pointing. Beyond that the hand is treated as resting (for example lowered to a desk):
    # no cursor, no clicks.
    slack: float = 0.08
    click_frames: int = 2  # consecutive closed-fist frames needed to click
    click_cooldown_s: float = 0.35
    min_cutoff: float = 1.5
    beta: float = 0.8


PALM_POINTS = (0, 5, 9, 13, 17)  # wrist + the four finger bases: barely move when the hand closes


class PointerTracker:
    """Turns landmarks into a smoothed cursor position and fist "clicks".

    The cursor follows the palm centre rather than a fingertip, so closing the
    hand into a fist hardly moves it. When the fist closes, the cursor is frozen
    at where it was a couple of frames earlier, so the click lands on what the
    user was pointing at. The hand must open again before the next click.
    """

    def __init__(self, config: Optional[PointerConfig] = None):
        self.cfg = config or PointerConfig()
        self._fx = OneEuroFilter(self.cfg.min_cutoff, self.cfg.beta)
        self._fy = OneEuroFilter(self.cfg.min_cutoff, self.cfg.beta)
        self._recent: Deque[Tuple[float, float]] = deque(maxlen=3)
        self._closed_frames = 0
        self._armed = False
        self._frozen: Optional[Tuple[float, float]] = None
        self._last_click = -1e9

    def reset(self) -> None:
        self._fx.reset()
        self._fy.reset()
        self._recent.clear()
        self._closed_frames = 0
        self._armed = False
        self._frozen = None

    def _map(self, nx: float, ny: float) -> Tuple[float, float, bool]:
        x0, y0, x1, y1 = self.cfg.region
        mx = (nx - x0) / max(x1 - x0, 1e-6)
        my = (ny - y0) / max(y1 - y0, 1e-6)
        sl = self.cfg.slack
        inside = -sl <= mx <= 1 + sl and -sl <= my <= 1 + sl
        return min(1.0, max(0.0, mx)), min(1.0, max(0.0, my)), inside

    def update(
        self,
        landmarks: Optional[Sequence[Point]],
        finger_states: Optional[Sequence[bool]],
        width: float,
        height: float,
        now: Optional[float] = None,
    ) -> Tuple[dict, Optional[dict]]:
        """Return (pointer, click). pointer is {"hand", "inside", "x", "y", "closed"}; click is
        {"x", "y"} on the frame a fist click is detected, else None."""
        now = time.monotonic() if now is None else now
        if not landmarks or len(landmarks) != 21 or not finger_states or width <= 0 or height <= 0:
            self.reset()
            return {"hand": False}, None

        cx = sum(landmarks[i][0] for i in PALM_POINTS) / len(PALM_POINTS)
        cy = sum(landmarks[i][1] for i in PALM_POINTS) / len(PALM_POINTS)
        mx, my, inside = self._map(cx / width, cy / height)
        if not inside:
            # Resting hand: hide the cursor and require a fresh open hand before clicking.
            self._armed = False
            self._closed_frames = 0
            self._frozen = None
            self._recent.clear()
            self._fx.reset()
            self._fy.reset()
            return {"hand": True, "inside": False}, None
        pos = (self._fx(mx, now), self._fy(my, now))

        closed = not any(finger_states[1:5])  # all four fingers folded; the thumb is ignored
        click = None
        if closed:
            if self._frozen is None:
                self._frozen = self._recent[0] if self._recent else pos
            pos = self._frozen
            self._closed_frames += 1
            if self._armed and self._closed_frames >= self.cfg.click_frames and now - self._last_click >= self.cfg.click_cooldown_s:
                click = {"x": round(pos[0], 4), "y": round(pos[1], 4)}
                self._armed = False
                self._last_click = now
        else:
            self._closed_frames = 0
            self._frozen = None
            self._armed = True
            self._recent.append(pos)

        pointer = {"hand": True, "inside": True, "x": round(pos[0], 4), "y": round(pos[1], 4), "closed": closed}
        return pointer, click
