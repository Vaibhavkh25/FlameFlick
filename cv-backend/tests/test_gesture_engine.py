"""Unit tests for the camera-independent gesture logic.

Run from cv-backend/:  python -m unittest discover -s tests -v
"""

import math
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from gesture_engine import (  # noqa: E402
    ACTIONS,
    DebounceConfig,
    FingerCounter,
    GestureDebouncer,
    OneEuroFilter,
    PointerConfig,
    PointerTracker,
    action_for,
    count_fingers,
)


def synthetic_hand(extended, rotation_deg=0.0, mirror=False):
    """Build 21 landmarks for an upright hand with the given fingers extended.

    `extended` is a set of finger names: thumb, index, middle, ring, pinky.
    Coordinates are in pixels with y growing downwards (image convention).
    """
    wrist = (0.0, 0.0)
    pts = [wrist] + [(0.0, 0.0)] * 20
    # Finger base x-offsets (right hand, palm facing camera); y negative = up.
    bases = {"index": -30, "middle": -10, "ring": 10, "pinky": 30}
    start = {"index": 5, "middle": 9, "ring": 13, "pinky": 17}
    for name, bx in bases.items():
        i = start[name]
        mcp = (bx, -90)
        if name in extended:
            pip, dip, tip = (bx, -130), (bx, -155), (bx, -180)
        else:  # curled: tip folds back towards the palm
            pip, dip, tip = (bx, -115), (bx, -95), (bx, -80)
        pts[i:i + 4] = [mcp, pip, dip, tip]
    # Thumb: CMC, MCP, IP, TIP
    if "thumb" in extended:
        thumb = [(-35, -25), (-60, -45), (-85, -60), (-110, -70)]
    else:  # tucked across the palm
        thumb = [(-35, -25), (-45, -50), (-30, -70), (-12, -82)]
    pts[1:5] = thumb

    out = []
    r = math.radians(rotation_deg)
    for x, y in pts:
        if mirror:
            x = -x
        xr = x * math.cos(r) - y * math.sin(r)
        yr = x * math.sin(r) + y * math.cos(r)
        out.append((xr + 320, yr + 400))
    return out


FINGERS = ["thumb", "index", "middle", "ring", "pinky"]


class CountFingersTest(unittest.TestCase):
    def test_fist_is_zero(self):
        self.assertEqual(count_fingers(synthetic_hand(set())), 0)

    def test_open_palm_is_five(self):
        self.assertEqual(count_fingers(synthetic_hand(set(FINGERS))), 5)

    def test_counts_one_to_four(self):
        cases = {
            1: {"index"},
            2: {"index", "middle"},
            3: {"index", "middle", "ring"},
            4: {"index", "middle", "ring", "pinky"},
        }
        for expected, ext in cases.items():
            with self.subTest(expected=expected):
                self.assertEqual(count_fingers(synthetic_hand(ext)), expected)

    def test_left_and_right_hands_agree(self):
        for ext in [set(), {"thumb"}, {"thumb", "index"}, set(FINGERS)]:
            with self.subTest(ext=ext):
                self.assertEqual(
                    count_fingers(synthetic_hand(ext)),
                    count_fingers(synthetic_hand(ext, mirror=True)),
                )

    def test_tolerates_rotation(self):
        for angle in (-30, -15, 15, 30):
            with self.subTest(angle=angle):
                self.assertEqual(count_fingers(synthetic_hand({"index", "middle"}, rotation_deg=angle)), 2)

    def test_invalid_input(self):
        self.assertIsNone(count_fingers([]))
        self.assertIsNone(count_fingers(None))
        self.assertIsNone(count_fingers([(0, 0)] * 21))


class ActionMappingTest(unittest.TestCase):
    def test_mapping_table(self):
        self.assertEqual(ACTIONS, {0: "CANCEL", 1: "PREV", 2: "NEXT", 3: "SELECT", 4: "BACK", 5: "CONFIRM"})
        self.assertIsNone(action_for(None))
        self.assertEqual(action_for(3), "SELECT")


class DebouncerTest(unittest.TestCase):
    def feed(self, deb, count, frames, start, dt=1 / 30):
        fired = []
        t = start
        for _ in range(frames):
            out = deb.update(count, now=t)
            if out is not None:
                fired.append((out, round(t, 3)))
            t += dt
        return fired, t

    def make(self, **kw):
        cfg = DebounceConfig(stable_frames=5, cooldown_s=0.5, repeat_s=1.5, confirm_hold_s=0.9)
        for k, v in kw.items():
            setattr(cfg, k, v)
        return GestureDebouncer(cfg)

    def test_requires_stable_frames(self):
        deb = self.make()
        fired, _ = self.feed(deb, 2, 4, 0.0)
        self.assertEqual(fired, [])
        fired, _ = self.feed(deb, 2, 1, 1.0)
        self.assertEqual(len(fired), 1)

    def test_flicker_never_fires(self):
        deb = self.make()
        t = 0.0
        for i in range(60):
            self.assertIsNone(deb.update(1 if i % 2 else 2, now=t))
            t += 1 / 30

    def test_held_gesture_does_not_spam(self):
        deb = self.make()
        fired, _ = self.feed(deb, 3, 60, 0.0)  # two seconds of holding
        self.assertEqual(len(fired), 2)  # initial + one repeat after 1.5 s

    def test_repeat_disabled(self):
        deb = self.make(repeat_s=0)
        fired, _ = self.feed(deb, 3, 120, 0.0)
        self.assertEqual(len(fired), 1)

    def test_confirm_needs_longer_hold(self):
        deb = self.make()
        fired, _ = self.feed(deb, 5, 20, 0.0)  # ~0.66 s
        self.assertEqual(fired, [])
        fired, _ = self.feed(deb, 5, 10, 20 / 30)
        self.assertEqual(len(fired), 1)
        self.assertGreaterEqual(fired[0][1], 0.9)

    def test_losing_hand_resets(self):
        deb = self.make()
        fired, t = self.feed(deb, 2, 6, 0.0)
        self.assertEqual(len(fired), 1)
        deb.update(None, now=t)
        fired, _ = self.feed(deb, 2, 6, t + 0.6)  # after cooldown, a fresh gesture fires again
        self.assertEqual(len(fired), 1)

    def test_cooldown_between_different_gestures(self):
        deb = self.make(cooldown_s=1.0)
        fired1, t = self.feed(deb, 1, 5, 0.0)
        fired2, _ = self.feed(deb, 2, 5, t)  # within 1 s cooldown
        self.assertEqual(len(fired1), 1)
        self.assertEqual(fired2, [])


if __name__ == "__main__":
    unittest.main()


def with_ring_tip_score(pts, score):
    """Move the ring fingertip so its extension score equals `score` (1.0 = threshold)."""
    wx, wy = pts[0]
    px, py = pts[14]
    target = math.hypot(px - wx, py - wy) * 1.1 * score
    pts = list(pts)
    dx = px - wx
    pts[16] = (px, wy - math.sqrt(target ** 2 - dx ** 2))
    return pts


class FingerCounterHysteresisTest(unittest.TestCase):
    def test_matches_stateless_count_on_clear_hands(self):
        counter = FingerCounter()
        for n in range(6):
            hand = synthetic_hand(set(FINGERS[:n]) if n else set())
            self.assertEqual(counter.update(hand), count_fingers(hand))

    def test_raised_finger_dipping_below_threshold_stays_counted(self):
        three = synthetic_hand({"index", "middle", "ring"})
        wobble = with_ring_tip_score(three, 0.96)
        self.assertEqual(count_fingers(wobble), 2)  # stateless count flickers
        counter = FingerCounter(margin=0.08)
        self.assertEqual(counter.update(three), 3)
        self.assertEqual(counter.update(wobble), 3)  # hysteresis holds it
        self.assertEqual(counter.update(with_ring_tip_score(three, 0.85)), 2)  # clearly folded

    def test_folded_finger_must_clearly_rise(self):
        two = synthetic_hand({"index", "middle"})
        nudge = with_ring_tip_score(two, 1.04)
        self.assertEqual(count_fingers(nudge), 3)
        counter = FingerCounter(margin=0.08)
        self.assertEqual(counter.update(two), 2)
        self.assertEqual(counter.update(nudge), 2)
        self.assertEqual(counter.update(with_ring_tip_score(two, 1.15)), 3)

    def test_losing_the_hand_resets(self):
        counter = FingerCounter()
        counter.update(synthetic_hand({"index"}))
        self.assertIsNone(counter.update(None))
        self.assertEqual(counter.update(synthetic_hand(set(FINGERS))), 5)


OPEN = [True, True, True, True, True]
FIST = [False, False, False, False, False]
THUMB_OUT_FIST = [True, False, False, False, False]


def palm_at(px, py, w=640, h=480):
    """21 landmarks whose palm points (0, 5, 9, 13, 17) average to (px, py) in pixels."""
    return [(px, py)] * 21


class PointerTrackerTest(unittest.TestCase):
    def make(self, **kw):
        return PointerTracker(PointerConfig(region=(0.0, 0.0, 1.0, 1.0), **kw))

    def test_maps_palm_through_active_region(self):
        t = PointerTracker(PointerConfig(region=(0.25, 0.25, 0.75, 0.75)))
        p, _ = t.update(palm_at(320, 240), OPEN, 640, 480, now=0.0)
        self.assertAlmostEqual(p["x"], 0.5, places=3)
        self.assertAlmostEqual(p["y"], 0.5, places=3)
        t.reset()
        p, _ = t.update(palm_at(160 - 10, 360 + 10), OPEN, 640, 480, now=0.0)  # just past the corner
        self.assertTrue(p["inside"])
        self.assertEqual((p["x"], p["y"]), (0.0, 1.0))  # clamped to the screen

    def test_resting_hand_outside_the_region_is_ignored(self):
        t = PointerTracker(PointerConfig(region=(0.2, 0.15, 0.8, 0.7), click_frames=1))
        low = palm_at(320, 470)  # hand lowered to the bottom of the frame
        p, c = t.update(low, OPEN, 640, 480, now=0.0)
        self.assertEqual(p, {"hand": True, "inside": False})
        self.assertIsNone(t.update(low, FIST, 640, 480, now=0.1)[1])
        # Raising the hand into the region and making a fist from there still clicks.
        t.update(palm_at(320, 200), OPEN, 640, 480, now=0.2)
        self.assertIsNotNone(t.update(palm_at(320, 200), FIST, 640, 480, now=0.3)[1])

    def test_fist_after_open_hand_clicks_once_at_frozen_position(self):
        t = self.make(click_frames=2)
        now = 0.0
        for _ in range(5):  # hover over (0.3, 0.4)
            t.update(palm_at(192, 192), OPEN, 640, 480, now=now)
            now += 0.1
        p, c = t.update(palm_at(260, 230), FIST, 640, 480, now=now)  # hand shifts while closing
        self.assertTrue(p["closed"])
        self.assertIsNone(c)  # needs two closed frames
        now += 0.1
        p, c = t.update(palm_at(260, 230), FIST, 640, 480, now=now)
        self.assertIsNotNone(c)
        self.assertAlmostEqual(c["x"], 0.3, places=2)  # the spot pointed at before closing
        self.assertAlmostEqual(c["y"], 0.4, places=2)
        for _ in range(5):  # keeping the fist closed doesn't click again
            now += 0.1
            self.assertIsNone(t.update(palm_at(260, 230), FIST, 640, 480, now=now)[1])

    def test_must_reopen_before_next_click(self):
        t = self.make(click_frames=1, click_cooldown_s=0.0)
        t.update(palm_at(100, 100), OPEN, 640, 480, now=0.0)
        self.assertIsNotNone(t.update(palm_at(100, 100), FIST, 640, 480, now=0.1)[1])
        self.assertIsNone(t.update(palm_at(100, 100), FIST, 640, 480, now=0.2)[1])
        t.update(palm_at(100, 100), OPEN, 640, 480, now=0.3)
        self.assertIsNotNone(t.update(palm_at(100, 100), FIST, 640, 480, now=0.4)[1])

    def test_thumb_does_not_matter_for_a_fist(self):
        t = self.make(click_frames=1)
        t.update(palm_at(100, 100), OPEN, 640, 480, now=0.0)
        self.assertIsNotNone(t.update(palm_at(100, 100), THUMB_OUT_FIST, 640, 480, now=0.1)[1])

    def test_hand_that_appears_as_a_fist_does_not_click(self):
        t = self.make(click_frames=1)
        self.assertIsNone(t.update(palm_at(100, 100), FIST, 640, 480, now=0.0)[1])
        self.assertIsNone(t.update(palm_at(100, 100), FIST, 640, 480, now=0.1)[1])

    def test_losing_the_hand_resets(self):
        t = self.make(click_frames=1)
        t.update(palm_at(100, 100), OPEN, 640, 480, now=0.0)
        self.assertEqual(t.update(None, None, 640, 480, now=0.1)[0], {"hand": False})
        self.assertIsNone(t.update(palm_at(100, 100), FIST, 640, 480, now=0.2)[1])

    def test_one_euro_filter_damps_jitter(self):
        f = OneEuroFilter(min_cutoff=1.0, beta=0.0)
        out = [f(0.5 + (0.01 if i % 2 else -0.01), i / 30) for i in range(60)]
        self.assertLess(max(out[30:]) - min(out[30:]), 0.01)  # raw jitter spans 0.02
