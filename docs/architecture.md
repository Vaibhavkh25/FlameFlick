# FlameFlick architecture

This document explains how the pieces fit together and why they are built the way they are. For setup steps see [setup-guide.md](setup-guide.md); for an overview see the [README](../README.md).

## 1. Components

```mermaid
flowchart TB
    subgraph KioskPC["Kiosk PC (one per location)"]
        direction TB
        Cam[(USB webcam)]
        subgraph CV["cv-backend (Python)"]
            Worker["CameraWorker thread<br/>capture → MediaPipe → count → debounce"]
            WS["WebSocket server :8765"]
            HTTP["HTTP server :8766<br/>/stream /snapshot.jpg /health"]
        end
        Browser["Kiosk browser<br/>Next.js app"]
        Cam --> Worker
        Worker -- event queue --> WS
        Worker -- latest JPEG --> HTTP
        WS --> Browser
        HTTP --> Browser
    end
    Browser -- "REST /api (JWT)" --> API
    subgraph Cloud["Hosted services"]
        API["NestJS API"]
        DB[(PostgreSQL)]
        API --> DB
    end
    API -- optional --> Razorpay
```

| Component | Runs where | State it owns |
| --- | --- | --- |
| Gesture server | Each kiosk PC | None (latest frame and counters in memory) |
| Kiosk frontend | Any static host, loaded by the kiosk browser | Cart, theme, gesture setting and (offline mode) demo wallet and orders in `localStorage` |
| API | Container or VM | Nothing in memory between requests; everything is in PostgreSQL |
| PostgreSQL | Managed service or container | Users, catalogue, orders, wallet ledger, settlements, food log |

## 2. Gesture server internals (`cv-backend/`)

### Threads and loops

- **CameraWorker** (one background thread) owns the `cv2.VideoCapture`. It reads a frame, mirrors it, runs the hand tracker, draws the overlay, JPEG-encodes it into `SharedState`, and passes the finger count to the debouncer. If the camera fails it records the error and retries every `--retry` seconds.
- **HTTP server** (`ThreadingHTTPServer`, daemon threads) serves the latest JPEG as `multipart/x-mixed-replace` (`/stream`), a single frame (`/snapshot.jpg`) and JSON status (`/health`). A placeholder frame is served while the camera is unavailable, so the kiosk preview never breaks.
- **asyncio loop** runs the WebSocket server. A broadcaster waits on a thread-safe queue (0.5 s timeout so Ctrl+C stays responsive) and sends each event to every connected client. New clients receive a `status` message right away.

Because one thread owns the camera, any number of browser tabs can connect without opening the camera twice. Frames are only processed once.

### Hand tracking backends

`HandTracker` chooses between:

1. **Solutions API** (`mp.solutions.hands`) when the installed MediaPipe still has it.
2. **Tasks API** (`mediapipe.tasks.vision.HandLandmarker`, `VIDEO` running mode) otherwise, or when `--force-tasks` is passed. This needs `models/hand_landmarker.task` (`python download_model.py`).

Both return the same 21 normalised landmarks, so the rest of the pipeline doesn't care which one ran.

### Finger counting (`gesture_engine.count_fingers`)

- Index to pinky: a finger is extended when its tip is more than 1.1 × as far from the wrist as its PIP joint. Distances are used instead of raw y coordinates, so a tilted hand still counts correctly.
- Thumb: extended when its tip is well away from the index MCP joint (more than 0.55 × the palm size, measured wrist to middle MCP) and farther from the pinky MCP than the thumb's IP joint is. This works for left and right hands, mirrored or not, unlike the common `tip.x > ip.x` check.
- The count is 0–5. Zero (a fist) maps to CANCEL.

### Hysteresis (`FingerCounter`)

A live camera produces fingers that sit right on the threshold, such as a ring finger half-raised while showing three. Counted frame by frame, such a finger flips between raised and folded, and the count flickers (3, 2, 3…). During live testing this produced stray NEXT events while a user held SELECT.

`FingerCounter` keeps each finger's last state. A folded finger must score above `1 + margin` to count as raised, and a raised finger must drop below `1 - margin` to count as folded (`--hysteresis`, default 0.08). Clear poses are counted exactly as before; only borderline fingers are held steady.

### Pointer mode (`PointerTracker`)

The default gesture style is a hand cursor:

1. **Position.** The palm centre (mean of the wrist and the four finger bases) is used, because these points barely move when the fingers fold. The central part of the image given by `--pointer-region` is mapped to the full screen and clamped.
2. **Smoothing.** A One Euro filter per axis removes jitter while the hand is still, but follows quickly when it moves. The browser then glides the cursor towards each new position every animation frame, so a 10 fps camera still looks smooth.
3. **Click.** When all four fingers are folded (the thumb is ignored) for `--click-frames` consecutive frames, a `click` event fires once. The cursor is frozen at its position from a couple of frames before the fist closed, so the click lands on what the user pointed at. The hand must open again before another click, with a 0.35 s minimum gap.
4. **Resting hands.** If the palm is more than 8% outside the mapped area (for example a hand lowered to a desk), the tracker reports `inside: false`. The kiosk hides the cursor and no clicks are possible until the hand is raised again.

In the browser, `HandCursor` highlights the control under the cursor (`elementFromPoint` + nearest clickable ancestor, restricted to the open dialog if there is one, skipping `[data-gesture-ignore]` and disabled controls), clicks it on a `click` event (text fields are focused instead), and scrolls the page when the cursor has rested in the top or bottom 12% of the screen for 0.4 s and is not over a control.

### Debouncing (`GestureDebouncer`)

| Setting | Default | Effect |
| --- | --- | --- |
| `stable_frames` | 6 | The same count must be seen in 6 consecutive frames before it can fire |
| `cooldown_s` | 0.7 | Minimum time between any two events |
| `repeat_s` | 1.6 | A held gesture fires again after this long (0 disables repeat) |
| `confirm_hold_s` | 0.9 | An open palm (CONFIRM) must be held this long before it fires |

When the hand leaves the frame the debouncer resets, so showing the same gesture again fires immediately.

## 3. Kiosk frontend (`platform/frontend/`)

### Modes

| | Offline demo mode | Live mode |
| --- | --- | --- |
| When | `NEXT_PUBLIC_API_URL` empty, API unreachable, or nobody signed in | API healthy **and** user signed in |
| Catalogue | API if reachable, else bundled `data/catalog.json` | API |
| Prices | `lib/pricing.ts` (same rules as the API) | API re-prices every order |
| Wallet | `localStorage` (`ff_wallet`), 500 starting credits | `/users/me/wallet` |
| Orders | `localStorage` (`ff_orders`); status advances on a timer | `/orders/mine`, polled every 10 s |

### State

- `AuthContext`: user, token, `apiOnline` (health probe every 30 s), `liveMode`.
- `CartContext`: cart lines (persisted, synced across tabs), promo code, totals. A promo is dropped automatically when the cart no longer qualifies.
- `WalletContext`: balance and history from the API (live) or `localStorage` (offline).
- `ThemeContext`: dark (default) or light.

### Gesture navigation (`hooks/useGestureNav.ts`)

- Connects to the gesture WebSocket while gestures are enabled and reconnects with exponential back-off (1 s up to 15 s).
- **Targets** are visible links, buttons and inputs, minus anything inside `[data-gesture-ignore]` (for example the camera dock and text fields). When a dialog is open, only its contents are targets.
- **NEXT / PREV** move a highlight ring through the targets and scroll it into view. **SELECT** clicks the highlighted target. **BACK** clicks the `[data-gesture-remove]` button of the highlighted `[data-cart-line]`, otherwise navigates back. **CONFIRM** clicks the page's `[data-gesture-confirm]` element, otherwise opens the cart. **CANCEL** clears the highlight and closes the open dialog.
- With gestures enabled, Alt+0 … Alt+5 run the same actions, for testing without a camera.

### Design system

`styles/globals.css` defines the tokens and components. The dark theme uses deep indigo surfaces (`--char` #13131d, `--surface` #1e1f2e) so food photos and the flame accent carry the colour; the light theme uses a near-white base (#f6f6fb) with white cards. `--flame` (#ff5d2a to #ffb547) is kept for the brand and primary actions, `--smoke` (periwinkle) marks everything gesture-related, and `--leaf` and `--chili` mark veg/non-veg and success/error. Headings use Bricolage Grotesque and body text uses Figtree, both loaded with `next/font`. The camera dock's six "flame pips" light up to show the finger count the server currently sees. Motion respects `prefers-reduced-motion`.

## 4. API (`platform/backend/`)

### Modules

| Module | Responsibility |
| --- | --- |
| `auth` | Customer sign-up (always CUSTOMER, with signup credits), vendor sign-up (VENDOR + PENDING outlet), login, JWT strategy |
| `users` | Profile, profile edit, password change, admin user list, `WalletService` (atomic debit, credit, history) |
| `vendors` | Public catalogue (ACTIVE outlets only); vendor/admin outlet settings, outlet orders and status transitions; admin approvals |
| `menu` | Public menu; vendor/admin item create and update; admin top sellers |
| `orders` | Quote, create (server-side pricing), list, detail, cancel with refund |
| `payments` | Config, demo wallet payment, Razorpay order, verify and failure |
| `pickup` | Verify a 6-digit pickup code and complete the order |
| `settlements` | Commission and payout per vendor and period (idempotent) |
| `nutrition` | Daily and weekly totals from the food log |
| `health` | Liveness plus database check |
| `cron` | Runs yesterday's settlements at 01:00 (disable with `SETTLEMENT_CRON=off`) |

### Request pipeline

1. CORS check against `CORS_ORIGINS`.
2. `ValidationPipe` with `whitelist`, `forbidNonWhitelisted` and `transform`. Unknown fields such as `userId`, `role` or `promoDiscount` are rejected with 400.
3. `JwtAuthGuard` verifies the token; the strategy reloads the user so role changes apply immediately.
4. `RolesGuard` checks `@Roles(...)`. Vendor endpoints also check that the vendor owns the outlet.

### Money handling

- `utils/pricing.ts` computes subtotal, promo discount, platform fee, tax and total, rounded to 2 decimals. The frontend has a copy only for display and offline mode.
- Orders store every component (`subtotal`, `discount`, `platformFee`, `tax`, `totalAmount`) and each item's price at order time.
- Demo wallet debits use `updateMany where walletBalance >= amount` inside a transaction, then write a `WalletTransaction` with the resulting balance. A concurrent second payment finds no matching row and fails cleanly.
- Settlements split the promo discount across vendors in proportion to their subtotals (`utils/commission.ts`), then apply each vendor's commission percentage. A unique index on `(vendorId, periodStart, periodEnd)` makes re-runs safe.

### Accounts and outlet approval

```mermaid
stateDiagram-v2
    [*] --> PENDING: vendor signs up
    PENDING --> ACTIVE: admin approves
    PENDING --> SUSPENDED: admin rejects
    ACTIVE --> SUSPENDED: admin suspends
    SUSPENDED --> ACTIVE: admin reactivates
```

- `POST /auth/register/vendor` runs in one transaction: it creates the outlet (status `PENDING`, `isOpen` false, an outlet code such as `GLK-4821` made from the name's initials) and the `VENDOR` user linked to it. If the generated code is already taken, it retries with a new one.
- The public routes (`GET /vendors`, `GET /vendors/:id`, `GET /vendors/:id/menu`, `GET /menu`, `GET /menu/:id`) filter on `status = ACTIVE`, so an unapproved or suspended outlet and its dishes are invisible to customers. Order creation also refuses items from an outlet that is not `ACTIVE` and open.
- A vendor reads its own outlet through `GET /vendors/mine`, which returns any status and every menu item, including hidden ones. Opening for orders is refused until the outlet is `ACTIVE`.
- Anything other than `ACTIVE` also sets `isOpen` to false.

### Order state machine

`utils/order-status.ts` lists the allowed transitions:

| From | To |
| --- | --- |
| PLACED | CONFIRMED, CANCELLED |
| CONFIRMED | PREPARING, CANCELLED |
| PREPARING | READY |
| READY | COMPLETED |

Payment moves PLACED to CONFIRMED. Vendors move CONFIRMED → PREPARING → READY. Only a successful pickup scan moves READY to COMPLETED. Customers can cancel while an order is PLACED or CONFIRMED. Paid wallet orders are refunded automatically; card/UPI (Razorpay) orders must be refunded by staff from the Razorpay dashboard, so the API refuses to cancel them.

## 5. Security notes

- No secrets in the frontend. Razorpay's key secret and the JWT secret are read only by the API.
- Passwords are hashed with bcrypt (cost 10).
- Pickup codes come from `crypto.randomInt` and are compared in constant time. Razorpay signatures are verified with HMAC-SHA256 and a constant-time comparison.
- The seed refuses to run in production unless explicitly allowed.
- The gesture server binds to `127.0.0.1` by default; camera frames never leave the kiosk.
- Known gaps are listed in the README under *Known limitations* (no webhook, no idle sign-out, no password reset).
