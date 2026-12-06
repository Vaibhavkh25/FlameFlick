"""FlameFlick CV server — webcam → MediaPipe hand tracking → gesture events.

Exposes two local services:
  * WebSocket  ws://<host>:8765            gesture events (JSON) for the kiosk UI
  * HTTP       http://<host>:8766/stream   annotated MJPEG preview
               http://<host>:8766/health   JSON status (camera, fps, clients, last gesture)
               http://<host>:8766/snapshot.jpg  single annotated frame

A single capture thread owns the camera, independent of how many browser
clients are connected. If the camera is missing or busy, the server keeps
running, reports `camera: false` on /health, streams a placeholder frame and
retries periodically.

Run `python cv_server.py --help` for all options. `--simulate` lets you drive
gestures from the keyboard (type 0-5 + Enter) without a webcam or MediaPipe.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import logging
import os
import queue
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Optional, Set, Tuple

from gesture_engine import ACTIONS, DebounceConfig, FingerCounter, GestureDebouncer, PointerConfig, PointerTracker, action_for

log = logging.getLogger("flameflick.cv")


# ── Shared state between capture thread, HTTP server and WebSocket server ──
class SharedState:
    def __init__(self) -> None:
        self.lock = threading.Lock()
        self.jpeg: Optional[bytes] = None
        self.camera_ok = False
        self.camera_error: Optional[str] = None
        self.hand_visible = False
        self.fingers: Optional[int] = None
        self.fps = 0.0
        self.last_event: Optional[dict] = None
        self.ws_clients = 0
        self.mode = "camera"

    def snapshot(self) -> dict:
        with self.lock:
            return {
                "status": "ok",
                "service": "flameflick-cv",
                "mode": self.mode,
                "camera": self.camera_ok,
                "cameraError": self.camera_error,
                "handVisible": self.hand_visible,
                "fingers": self.fingers,
                "fps": round(self.fps, 1),
                "clients": self.ws_clients,
                "lastEvent": self.last_event,
                "actions": {str(k): v for k, v in ACTIONS.items()},
            }


STATE = SharedState()
EVENTS: "queue.Queue[dict]" = queue.Queue()


def make_event(count: int, source: str) -> dict:
    return {
        "type": "gesture",
        "gesture": str(count),
        "fingers": count,
        "action": action_for(count),
        "source": source,
        "ts": time.time(),
    }


def send_pointer(pointer: dict) -> None:
    """Queue a cursor update for the kiosk (pointer mode). Not logged: sent every frame."""
    EVENTS.put({"type": "pointer", **pointer})


def publish_click(click: dict, source: str, speaker: Optional["Speaker"] = None) -> None:
    event = {"type": "click", "x": click["x"], "y": click["y"], "source": source, "ts": time.time()}
    EVENTS.put(event)
    log.info("click at (%.2f, %.2f)", click["x"], click["y"])
    if speaker:
        speaker.say("Click")


def publish(event: dict, speaker: Optional["Speaker"] = None) -> None:
    with STATE.lock:
        STATE.last_event = event
    EVENTS.put(event)
    log.info("gesture %s -> %s", event["fingers"], event["action"])
    if speaker:
        speaker.say(event["action"].capitalize())


# ── Optional spoken feedback (accessibility) ──
class Speaker:
    def __init__(self) -> None:
        import pyttsx3  # optional dependency

        self._q: "queue.Queue[str]" = queue.Queue(maxsize=4)
        self._engine = pyttsx3.init()
        self._engine.setProperty("rate", 160)
        threading.Thread(target=self._run, daemon=True).start()

    def say(self, text: str) -> None:
        try:
            self._q.put_nowait(text)
        except queue.Full:
            pass

    def _run(self) -> None:
        while True:
            text = self._q.get()
            self._engine.say(text)
            self._engine.runAndWait()


# ── Frames ──
def placeholder_jpeg(message: str) -> Optional[bytes]:
    try:
        import cv2
        import numpy as np
    except ImportError:
        return None
    img = np.full((360, 480, 3), (18, 21, 28), dtype=np.uint8)
    cv2.putText(img, "FlameFlick", (24, 60), cv2.FONT_HERSHEY_SIMPLEX, 1.0, (58, 180, 255), 2)
    for i, line in enumerate(message.split("\n")):
        cv2.putText(img, line, (24, 130 + i * 32), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (230, 230, 230), 1)
    ok, buf = cv2.imencode(".jpg", img)
    return buf.tobytes() if ok else None


def draw_palm_marker(img, pts, closed: bool) -> None:
    """Show where the cursor is tracking from (the palm centre) on the preview."""
    import cv2

    from gesture_engine import PALM_POINTS

    cx = int(sum(pts[i][0] for i in PALM_POINTS) / len(PALM_POINTS))
    cy = int(sum(pts[i][1] for i in PALM_POINTS) / len(PALM_POINTS))
    color = (60, 140, 255) if closed else (209, 179, 142)  # BGR: flame when clicking, smoke otherwise
    cv2.circle(img, (cx, cy), 14 if closed else 10, color, -1 if closed else 2, cv2.LINE_AA)


def draw_hud(img, fingers: Optional[int], fired: Optional[dict]) -> None:
    import cv2

    h, w = img.shape[:2]
    cv2.rectangle(img, (0, h - 44), (w, h), (20, 16, 14), -1)
    label = "No hand" if fingers is None else f"{fingers} finger(s): {action_for(fingers)}"
    cv2.putText(img, label, (12, h - 15), cv2.FONT_HERSHEY_SIMPLEX, 0.65, (210, 230, 255), 2)
    if fired and time.time() - fired["ts"] < 0.8:
        cv2.putText(img, fired["action"], (12, 40), cv2.FONT_HERSHEY_SIMPLEX, 1.1, (40, 120, 255), 3)


# ── Hand tracking (MediaPipe legacy Solutions API or Tasks API) ──
HAND_CONNECTIONS = [
    (0, 1), (1, 2), (2, 3), (3, 4), (0, 5), (5, 6), (6, 7), (7, 8), (5, 9), (9, 10), (10, 11), (11, 12),
    (9, 13), (13, 14), (14, 15), (15, 16), (13, 17), (17, 18), (18, 19), (19, 20), (0, 17),
]
DEFAULT_MODEL = os.path.join(os.path.dirname(os.path.abspath(__file__)), "models", "hand_landmarker.task")


class HandTracker:
    """Returns 21 (x, y) pixel landmarks for the most prominent hand, or None.

    MediaPipe < 0.10.30 ships the legacy `mp.solutions.hands` API; newer releases
    only ship the Tasks API, which needs the `hand_landmarker.task` model file
    (fetch it with `python download_model.py`).
    """

    def __init__(self, args: argparse.Namespace) -> None:
        import mediapipe as mp

        self._mp = mp
        self._ts = 0
        if hasattr(mp, "solutions") and not args.force_tasks:
            self.backend = "mediapipe-solutions"
            self._hands = mp.solutions.hands.Hands(
                static_image_mode=False,
                max_num_hands=1,
                model_complexity=0,
                min_detection_confidence=args.detection_confidence,
                min_tracking_confidence=args.tracking_confidence,
            )
            return

        from mediapipe.tasks.python import BaseOptions, vision

        if not os.path.isfile(args.model):
            raise RuntimeError(
                f"Hand model not found at {args.model}. Run `python download_model.py` "
                "(MediaPipe >= 0.10.30 needs the hand_landmarker.task model)."
            )
        self.backend = "mediapipe-tasks"
        options = vision.HandLandmarkerOptions(
            base_options=BaseOptions(model_asset_path=args.model),
            running_mode=vision.RunningMode.VIDEO,
            num_hands=1,
            min_hand_detection_confidence=args.detection_confidence,
            min_hand_presence_confidence=args.detection_confidence,
            min_tracking_confidence=args.tracking_confidence,
        )
        self._landmarker = vision.HandLandmarker.create_from_options(options)

    def process(self, bgr):
        import cv2

        h, w = bgr.shape[:2]
        rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
        if self.backend == "mediapipe-solutions":
            result = self._hands.process(rgb)
            if not result.multi_hand_landmarks:
                return None
            lms = result.multi_hand_landmarks[0].landmark
        else:
            self._ts = max(self._ts + 1, int(time.monotonic() * 1000))  # must strictly increase
            image = self._mp.Image(image_format=self._mp.ImageFormat.SRGB, data=rgb)
            result = self._landmarker.detect_for_video(image, self._ts)
            if not result.hand_landmarks:
                return None
            lms = result.hand_landmarks[0]
        return [(lm.x * w, lm.y * h) for lm in lms]

    def close(self) -> None:
        target = getattr(self, "_hands", None) or getattr(self, "_landmarker", None)
        if target is not None:
            target.close()


def draw_landmarks(img, pts) -> None:
    import cv2

    p = [(int(x), int(y)) for x, y in pts]
    for a, b in HAND_CONNECTIONS:
        cv2.line(img, p[a], p[b], (235, 200, 140), 2)
    for i, pt in enumerate(p):
        cv2.circle(img, pt, 5 if i in (4, 8, 12, 16, 20) else 3, (40, 120, 255), -1)


# ── Camera capture thread ──
class CameraWorker(threading.Thread):
    def __init__(self, args: argparse.Namespace, debouncer: GestureDebouncer, speaker: Optional[Speaker]):
        super().__init__(daemon=True, name="camera")
        self.args = args
        self.debouncer = debouncer
        self.counter = FingerCounter(margin=args.hysteresis)
        self.pointer = PointerTracker(PointerConfig(region=args.pointer_region, click_frames=args.click_frames))
        self._hand_was_visible = False
        self.speaker = speaker
        self.stop_flag = threading.Event()

    def _open_camera(self):
        import cv2

        backend = cv2.CAP_DSHOW if sys.platform == "win32" else cv2.CAP_ANY
        cap = cv2.VideoCapture(self.args.camera, backend)
        if not cap.isOpened():
            cap.release()
            cap = cv2.VideoCapture(self.args.camera)
        if not cap.isOpened():
            return None
        cap.set(cv2.CAP_PROP_FRAME_WIDTH, self.args.width)
        cap.set(cv2.CAP_PROP_FRAME_HEIGHT, self.args.height)
        cap.set(cv2.CAP_PROP_FPS, 30)
        ok, _ = cap.read()
        if not ok:
            cap.release()
            return None
        return cap

    def _set_camera_status(self, ok: bool, error: Optional[str]) -> None:
        with STATE.lock:
            STATE.camera_ok = ok
            STATE.camera_error = error
            if not ok:
                STATE.hand_visible = False
                STATE.fingers = None
        if not ok:
            frame = placeholder_jpeg(f"Camera unavailable\n{error or ''}\nRetrying every {self.args.retry}s")
            if frame:
                with STATE.lock:
                    STATE.jpeg = frame

    def run(self) -> None:
        try:
            import cv2
            tracker = HandTracker(self.args)
        except ImportError as exc:  # pragma: no cover - depends on environment
            self._set_camera_status(False, f"Missing dependency: {exc.name}")
            log.error("Cannot start camera pipeline: %s. Install requirements.txt or use --simulate.", exc)
            return
        except RuntimeError as exc:
            self._set_camera_status(False, str(exc))
            log.error("%s", exc)
            return
        log.info("Hand tracking backend: %s", tracker.backend)

        while not self.stop_flag.is_set():
            cap = self._open_camera()
            if cap is None:
                msg = f"Camera index {self.args.camera} could not be opened (missing, busy or permission denied)"
                log.warning("%s — retrying in %ss", msg, self.args.retry)
                self._set_camera_status(False, msg)
                self.stop_flag.wait(self.args.retry)
                continue

            log.info("Camera %s opened", self.args.camera)
            self._set_camera_status(True, None)
            frames, t0 = 0, time.monotonic()
            failures = 0

            while not self.stop_flag.is_set():
                ok, img = cap.read()
                if not ok:
                    failures += 1
                    if failures > 30:
                        log.warning("Camera stopped delivering frames; reopening")
                        break
                    time.sleep(0.03)
                    continue
                failures = 0

                if self.args.mirror:
                    img = cv2.flip(img, 1)
                pts = tracker.process(img)
                fingers: Optional[int] = None
                if pts:
                    draw_landmarks(img, pts)
                fingers = self.counter.update(pts or None)

                # Pointer mode: palm-tracking cursor, fist to click. Sent every frame while a
                # hand is visible, plus one "hand lost" update when it leaves the view.
                h_img, w_img = img.shape[:2]
                pointer, click = self.pointer.update(pts or None, self.counter.states, w_img, h_img)
                if pointer["hand"] or self._hand_was_visible:
                    send_pointer(pointer)
                self._hand_was_visible = pointer["hand"]
                if click is not None:
                    publish_click(click, "camera", self.speaker)
                if pts:
                    draw_palm_marker(img, pts, pointer.get("closed", False))

                fired = self.debouncer.update(fingers)
                if fired is not None:
                    publish(make_event(fired, "camera"), self.speaker)

                with STATE.lock:
                    last = STATE.last_event
                draw_hud(img, fingers, last)
                ok_jpg, buf = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, self.args.jpeg_quality])

                frames += 1
                elapsed = time.monotonic() - t0
                with STATE.lock:
                    STATE.hand_visible = fingers is not None
                    STATE.fingers = fingers
                    if ok_jpg:
                        STATE.jpeg = buf.tobytes()
                    if elapsed >= 1.0:
                        STATE.fps = frames / elapsed
                if elapsed >= 1.0:
                    frames, t0 = 0, time.monotonic()

            cap.release()
            self._set_camera_status(False, "Camera disconnected")

        tracker.close()


def simulate_from_stdin(speaker: Optional[Speaker]) -> None:
    """Keyboard-driven gestures for testing without a camera."""
    frame = placeholder_jpeg("Simulation mode\nType 0-5 + Enter in the server console")
    with STATE.lock:
        STATE.mode = "simulate"
        STATE.camera_ok = False
        STATE.camera_error = "Simulation mode (no camera)"
        STATE.jpeg = frame
    print("Simulation mode (Ctrl+C to quit). Type and press Enter:")
    print("  0-5        a finger-count gesture")
    print("  p X Y      move the pointer to X, Y (0-1, e.g. p 0.5 0.3)")
    print("  c          click (fist) at the pointer")
    print("  h          hand leaves the camera")
    pos = (0.5, 0.5)
    for line in sys.stdin:
        line = line.strip().lower()
        parts = line.split()
        if line.isdigit() and int(line) in ACTIONS:
            publish(make_event(int(line), "simulate"), speaker)
        elif parts[:1] == ["p"] and len(parts) == 3:
            try:
                pos = (min(1.0, max(0.0, float(parts[1]))), min(1.0, max(0.0, float(parts[2]))))
            except ValueError:
                print("  usage: p 0.5 0.3")
                continue
            send_pointer({"hand": True, "inside": True, "x": pos[0], "y": pos[1], "closed": False})
        elif line == "c":
            send_pointer({"hand": True, "inside": True, "x": pos[0], "y": pos[1], "closed": True})
            publish_click({"x": pos[0], "y": pos[1]}, "simulate", speaker)
        elif line == "h":
            send_pointer({"hand": False})
        elif line:
            print("  enter 0-5, 'p X Y', 'c' or 'h'")


# ── HTTP: MJPEG + health ──
def make_http_handler(allow_origin: str):
    class Handler(BaseHTTPRequestHandler):
        def _cors(self) -> None:
            self.send_header("Access-Control-Allow-Origin", allow_origin)
            self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")

        def do_OPTIONS(self) -> None:  # noqa: N802
            self.send_response(204)
            self._cors()
            self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
            self.end_headers()

        def do_GET(self) -> None:  # noqa: N802
            path = self.path.split("?")[0]
            if path == "/health":
                body = json.dumps(STATE.snapshot()).encode()
                self.send_response(200)
                self._cors()
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
            elif path == "/snapshot.jpg":
                with STATE.lock:
                    data = STATE.jpeg
                if not data:
                    self.send_error(503, "No frame available yet")
                    return
                self.send_response(200)
                self._cors()
                self.send_header("Content-Type", "image/jpeg")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)
            elif path == "/stream":
                self.send_response(200)
                self._cors()
                self.send_header("Content-Type", "multipart/x-mixed-replace; boundary=frame")
                self.end_headers()
                last = None
                try:
                    while True:
                        with STATE.lock:
                            data = STATE.jpeg
                        if data is not None and data is not last:
                            self.wfile.write(b"--frame\r\nContent-Type: image/jpeg\r\n")
                            self.wfile.write(f"Content-Length: {len(data)}\r\n\r\n".encode())
                            self.wfile.write(data + b"\r\n")
                            last = data
                        time.sleep(0.04)
                except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                    pass
            else:
                self.send_error(404)

        def log_message(self, fmt, *args) -> None:  # silence per-request logs
            pass

    return Handler


# ── WebSocket: gesture events ──
CLIENTS: Set = set()


async def ws_handler(websocket, path=None) -> None:  # `path` kept for websockets<11 compatibility
    CLIENTS.add(websocket)
    with STATE.lock:
        STATE.ws_clients = len(CLIENTS)
    log.info("UI client connected (%d total)", len(CLIENTS))
    try:
        await websocket.send(json.dumps({"type": "status", **STATE.snapshot()}))
        async for raw in websocket:
            try:
                msg = json.loads(raw)
            except (TypeError, ValueError):
                continue
            if msg.get("type") == "ping":
                await websocket.send(json.dumps({"type": "pong", "ts": time.time()}))
    except Exception:  # connection closed / reset
        pass
    finally:
        CLIENTS.discard(websocket)
        with STATE.lock:
            STATE.ws_clients = len(CLIENTS)
        log.info("UI client disconnected (%d left)", len(CLIENTS))


async def broadcaster() -> None:
    loop = asyncio.get_running_loop()

    def next_event() -> Optional[dict]:
        try:
            return EVENTS.get(timeout=0.5)  # timeout keeps Ctrl+C responsive
        except queue.Empty:
            return None

    while True:
        event = await loop.run_in_executor(None, next_event)
        if event is None or not CLIENTS:
            continue
        payload = json.dumps(event)
        await asyncio.gather(*(c.send(payload) for c in list(CLIENTS)), return_exceptions=True)


async def serve(args: argparse.Namespace) -> None:
    import websockets

    async with websockets.serve(ws_handler, args.host, args.ws_port):
        log.info("Gesture WebSocket on ws://%s:%d", args.host, args.ws_port)
        await broadcaster()


def env(name: str, default):
    value = os.environ.get(f"FLAMEFLICK_CV_{name}")
    if value is None:
        return default
    return type(default)(value) if not isinstance(default, bool) else value.lower() in ("1", "true", "yes")


def _region(text) -> Tuple[float, float, float, float]:
    if isinstance(text, tuple):
        return text
    try:
        x0, y0, x1, y1 = (float(v) for v in str(text).split(","))
    except ValueError:
        raise argparse.ArgumentTypeError("expected four numbers: x0,y0,x1,y1")
    if not (0 <= x0 < x1 <= 1 and 0 <= y0 < y1 <= 1):
        raise argparse.ArgumentTypeError("need 0 <= x0 < x1 <= 1 and 0 <= y0 < y1 <= 1")
    return (x0, y0, x1, y1)


def parse_args(argv=None) -> argparse.Namespace:
    p = argparse.ArgumentParser(description="FlameFlick gesture recognition server")
    p.add_argument("--host", default=env("HOST", "127.0.0.1"), help="bind address (use 0.0.0.0 to expose on LAN)")
    p.add_argument("--ws-port", type=int, default=env("WS_PORT", 8765))
    p.add_argument("--http-port", type=int, default=env("HTTP_PORT", 8766))
    p.add_argument("--camera", type=int, default=env("CAMERA_INDEX", 0))
    p.add_argument("--width", type=int, default=640)
    p.add_argument("--height", type=int, default=480)
    p.add_argument("--no-mirror", dest="mirror", action="store_false", help="disable selfie-style mirroring")
    p.add_argument("--jpeg-quality", type=int, default=70)
    p.add_argument("--detection-confidence", type=float, default=0.7)
    p.add_argument("--tracking-confidence", type=float, default=0.5)
    p.add_argument("--stable-frames", type=int, default=env("STABLE_FRAMES", 6))
    p.add_argument("--cooldown", type=float, default=env("COOLDOWN", 0.7), help="seconds between events")
    p.add_argument("--repeat", type=float, default=env("REPEAT", 1.6), help="re-fire interval when held (0 = off)")
    p.add_argument("--hysteresis", type=float, default=env("HYSTERESIS", 0.08), help="per-finger hysteresis margin; higher = steadier counts")
    p.add_argument(
        "--pointer-region",
        type=_region,
        default=env("POINTER_REGION", "0.2,0.15,0.8,0.7"),
        help="part of the camera image mapped to the whole screen in pointer mode: x0,y0,x1,y1 (0-1)",
    )
    p.add_argument("--click-frames", type=int, default=env("CLICK_FRAMES", 2), help="closed-fist frames needed to click in pointer mode")
    p.add_argument("--confirm-hold", type=float, default=env("CONFIRM_HOLD", 0.9), help="hold time for open-palm CONFIRM")
    p.add_argument("--model", default=env("MODEL", DEFAULT_MODEL), help="hand_landmarker.task path (Tasks API)")
    p.add_argument("--force-tasks", action="store_true", help="use the Tasks API even if legacy Solutions exist")
    p.add_argument("--retry", type=float, default=3.0, help="seconds between camera reconnect attempts")
    p.add_argument("--allow-origin", default=env("ALLOW_ORIGIN", "*"), help="CORS origin for /health and /stream")
    p.add_argument("--voice", action="store_true", default=env("VOICE", False), help="speak actions aloud (needs pyttsx3)")
    p.add_argument("--simulate", action="store_true", help="no camera: type 0-5 in the console to emit gestures")
    return p.parse_args(argv)


def main(argv=None) -> None:
    args = parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s  %(levelname)-7s %(message)s", datefmt="%H:%M:%S")

    speaker = None
    if args.voice:
        try:
            speaker = Speaker()
        except Exception as exc:  # pragma: no cover
            log.warning("Voice feedback disabled: %s", exc)

    http = ThreadingHTTPServer((args.host, args.http_port), make_http_handler(args.allow_origin))
    http.daemon_threads = True
    threading.Thread(target=http.serve_forever, daemon=True, name="http").start()
    log.info("MJPEG preview on http://%s:%d/stream (health: /health)", args.host, args.http_port)

    if args.simulate:
        threading.Thread(target=simulate_from_stdin, args=(speaker,), daemon=True).start()
    else:
        debouncer = GestureDebouncer(
            DebounceConfig(
                stable_frames=args.stable_frames,
                cooldown_s=args.cooldown,
                repeat_s=args.repeat,
                confirm_hold_s=args.confirm_hold,
            )
        )
        CameraWorker(args, debouncer, speaker).start()

    try:
        asyncio.run(serve(args))
    except KeyboardInterrupt:
        log.info("Shutting down")
    finally:
        http.shutdown()


if __name__ == "__main__":
    main()
