"""Download MediaPipe's hand landmark model (needed by MediaPipe >= 0.10.30).

Usage:  python download_model.py [--force]
Saves to cv-backend/models/hand_landmarker.task (~8 MB, Apache-2.0, published by Google).
"""

import os
import sys
import urllib.request

URL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/latest/hand_landmarker.task"
DEST = os.path.join(os.path.dirname(os.path.abspath(__file__)), "models", "hand_landmarker.task")


def main() -> int:
    if os.path.isfile(DEST) and "--force" not in sys.argv:
        print(f"Model already present: {DEST}")
        return 0
    os.makedirs(os.path.dirname(DEST), exist_ok=True)
    print(f"Downloading {URL}")
    tmp = DEST + ".part"
    urllib.request.urlretrieve(URL, tmp)
    os.replace(tmp, DEST)
    print(f"Saved {os.path.getsize(DEST) / 1e6:.1f} MB to {DEST}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
