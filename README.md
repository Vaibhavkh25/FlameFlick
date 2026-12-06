# FlameFlick

**FlameFlick is a touchless food-ordering kiosk for any shared campus: universities, colleges, office parks, hospitals or event venues.** Customers browse several food vendors, build one cart, pay and get a pickup code. They can do all of it by tapping the screen or with their hand in front of the kiosk camera: a cursor follows the palm and a fist clicks. Vendors sign up, wait for an admin's approval and then manage their own menu and orders.

The project has four parts:

| Part | Folder | What it does |
| --- | --- | --- |
| Kiosk web app | `platform/frontend` | Next.js 14 touch and gesture interface customers use |
| Ordering API | `platform/backend` | NestJS REST API with PostgreSQL (via Prisma), JWT auth, pricing, payments, vendor and admin tools |
| Gesture server | `cv-backend` | Python, OpenCV and MediaPipe hand tracking. Sends gesture events over WebSocket and the camera preview as MJPEG |
| Companion app | `platform/mobile` | Flutter prototype UI (see [Known limitations](#26-known-limitations)) |

The sample data (six vendors such as *Campus Café* and *Fresh Bowl*, placed in a *Main Lobby*, *Food Court* or *Library Wing*) is fictional. Replace it with your own venue's vendors before going live.

Presenting the project? [docs/flameflick-explained.md](docs/flameflick-explained.md) covers every technology's contribution, the workflows and why real money isn't integrated yet. New to the code? Start with [docs/technology-guide.md](docs/technology-guide.md), which explains every technology used, what it does here and how a request flows through the system. Setup steps are in [docs/setup-guide.md](docs/setup-guide.md) and design decisions in [docs/architecture.md](docs/architecture.md).

---

## Contents

1. [Project title and description](#flameflick)
2. [Problem statement](#2-problem-statement)
3. [Proposed solution](#3-proposed-solution)
4. [Main features](#4-main-features)
5. [Gesture interaction mapping](#5-gesture-interaction-mapping)
6. [Technology stack](#6-technology-stack)
7. [What each technology does](#7-what-each-technology-does)
8. [System architecture](#8-system-architecture)
9. [Application workflow](#9-application-workflow)
10. [Frontend and backend communication](#10-frontend-and-backend-communication)
11. [Computer vision workflow](#11-computer-vision-workflow)
12. [Database architecture](#12-database-architecture)
13. [Authentication workflow](#13-authentication-workflow)
14. [Payment workflow](#14-payment-workflow)
15. [Project directory structure](#15-project-directory-structure)
16. [Prerequisites](#16-prerequisites)
17. [Installation](#17-installation)
18. [Environment configuration](#18-environment-configuration)
19. [Database setup](#19-database-setup)
20. [Starting the backend](#20-starting-the-backend)
21. [Starting the frontend](#21-starting-the-frontend)
22. [Starting the computer vision server](#22-starting-the-computer-vision-server)
23. [Testing](#23-testing)
24. [Troubleshooting](#24-troubleshooting)
25. [Deployment](#25-deployment)
26. [Known limitations](#26-known-limitations)
27. [Future improvements](#27-future-improvements)
28. [License](#28-license)

More detail lives in [docs/architecture.md](docs/architecture.md) and [docs/setup-guide.md](docs/setup-guide.md).

---

## 2. Problem statement

Food counters on a busy campus have the same problems everywhere:

- **Queues at peak times.** Ordering, paying and waiting all happen at the same counter.
- **Shared touchscreens.** Self-service kiosks reduce queues, but every customer touches the same glass, and people with wet, greasy or full hands, gloves or limited fine-motor control find small touch targets hard.
- **Several vendors, several queues.** Someone who wants a drink from one outlet and a meal from another has to queue twice and pay twice.
- **No overview for operators.** Vendors don't see orders until a customer reaches the counter, and the venue operator has no simple view of sales or payouts.

## 3. Proposed solution

FlameFlick puts a kiosk (any computer with a screen, a browser and a webcam) at the venue:

- Customers order from **any number of vendors in one cart** and pay once. Each vendor sees only its own items.
- The kiosk works with **touch or with six hand gestures** recognised by the camera. Navigation uses large, highlighted targets, so a gesture never needs to be precise.
- Payment uses the **FlameFlick Wallet**, which holds *simulated* demo credits, or **Razorpay** when the operator configures real payment keys.
- Each order gets a **6-digit pickup code and QR code**. The vendor marks it preparing, then ready, and checks the code at handover.
- **Vendors** get a live order panel. **Admins** see top sellers, run commission settlements and list accounts.
- The kiosk also works **offline**: with no API configured it falls back to a bundled sample menu and keeps demo orders in the browser. That makes demos and UI work possible without a server.

## 4. Main features

**Customers (kiosk)**
- Browse vendors with search across vendor and dish names, category filters, ratings, preparation times and offers.
- Item details: veg or non-veg marker, bestseller tag and approximate calories and macros.
- A multi-vendor cart grouped by vendor, with quantity limits (20 per item) and promo codes (`FLAME10`, `WELCOME25`).
- A bill showing subtotal, discount, platform fee and tax. The server recalculates it, so client-side totals are never trusted.
- Checkout with the simulated FlameFlick Wallet or Razorpay (only offered when the server has keys).
- A pickup QR code and code, live order tracking (confirmed, preparing, ready, picked up) and cancellation with automatic wallet refund.
- Wallet top-ups and history (simulated credits).
- A weekly nutrition summary built from paid orders.
- Dark theme by default, with an optional light theme.

**Accounts**
- Anyone can create a **customer** account (name, email, optional phone, password). New customers get simulated wallet credits.
- A business can create a **vendor** account together with its outlet (outlet name, location, cuisines). The outlet starts as *waiting for approval*: customers can't see it until an admin approves it, but the vendor can already sign in and build the menu.
- Signed-in users can edit their name and phone and change their password from Profile.
- Guests can still order in offline demo mode without an account.
- Admin accounts are not open for sign-up; they come from the seed or an operator.

**Gesture control**
- **Hand cursor (default):** a cursor follows your palm and a fist clicks whatever is under it. Hold the cursor at the top or bottom edge to scroll.
- **Finger counts (optional):** six gestures for previous, next, select, back/remove, confirm and cancel (see [section 5](#5-gesture-interaction-mapping)). Switch styles in Profile.
- A live camera dock showing the preview, connection state and "flame pips" for the finger count it currently sees.
- Debouncing: a gesture must be stable for several frames, there is a cooldown between events, held gestures repeat at a slow rate, and confirming needs a longer hold.
- An on-screen guide the first time gestures are switched on.
- A keyboard fallback (Alt+0 to Alt+5) and a `--simulate` mode on the server, for testing without a camera.
- Optional spoken feedback (`--voice`).

**Vendors and admins**
- Vendor panel, in three tabs:
  - **Orders:** paid orders for the vendor's own outlet, one-click status changes, pickup verification by code or scanned QR.
  - **Menu:** add and edit dishes (price, category, description, image URL, veg flag, bestseller flag, calories and macros) and hide or show them.
  - **Outlet:** name, location, cuisines, preparation time, offer line and cover image, plus pausing or reopening ordering once approved.
- Admin dashboard: outlet approvals (approve, reject, suspend, reactivate), top sellers for the last 7 days, commission settlements for a date range (also run nightly, and safe to run twice) and the account list. Admins can also open any outlet in the vendor panel.

## 5. Gesture interaction mapping

Stand about an arm's length from the camera with your palm facing it. FlameFlick has two gesture styles; customers can switch between them in **Profile → Gesture style**.

### Hand cursor (default)

| Hand | What happens |
| --- | --- |
| 🖐️ Open hand, moving | A cursor follows the centre of your palm. The control under it is highlighted |
| ✊ Close into a fist | Clicks the highlighted control. Open your hand again before the next click |
| Cursor resting near the top or bottom edge | Scrolls the page (or the open dialog) after a short pause |
| Hand lowered out of the pointing area | Cursor hides; nothing is clicked, so a resting hand is ignored |

The cursor tracks the palm centre (wrist and finger bases) rather than a fingertip, so closing the hand barely moves it, and the click lands where the cursor was just before the fist closed. A central part of the camera image (`--pointer-region`, default `0.2,0.15,0.8,0.7`) is mapped to the whole screen, so you can reach the edges without your hand leaving the camera's view.

### Finger counts

| Hand sign | Fingers | Action | What happens in the kiosk |
| --- | --- | --- | --- |
| ☝️ | 1 | **Previous** | Move the highlight to the previous card or button; the page scrolls to keep it in view |
| ✌️ | 2 | **Next** | Move the highlight to the next card or button (wraps around at the end) |
| 🤟 | 3 | **Select** | Press the highlighted element: open a vendor or dish, or add to cart. With nothing highlighted, highlights the first option |
| 🖖 | 4 | **Back / remove** | In the cart, remove one of the highlighted item. Elsewhere, go back a page |
| 🖐️ | 5 (hold) | **Confirm** | Press the page's main action (go to cart, checkout, pay). Without one, open the cart |
| ✊ | 0 (fist) | **Cancel** | Close the open dialog and clear the highlight |

Open palm needs a longer hold (0.9 s by default) because it is also the natural resting pose of a raised hand. While a dialog is open, navigation stays inside it.

The same mapping is defined once in Python (`cv-backend/gesture_engine.py`, `ACTIONS`) and once in TypeScript (`platform/frontend/lib/gestures.ts`). Unit tests on both sides check it.

## 6. Technology stack

| Layer | Technologies |
| --- | --- |
| Computer vision | Python 3.10–3.13, OpenCV (`opencv-contrib-python`), MediaPipe Hands (Solutions API or Tasks `HandLandmarker`), `websockets`, standard-library HTTP server for MJPEG |
| Frontend | Next.js 14 (pages router), React 18, TypeScript, Tailwind CSS (utilities) plus a hand-written design system in `styles/globals.css`, `qrcode.react`, `next/font/local` with bundled fonts |
| Backend | NestJS 10, TypeScript, Prisma 5, PostgreSQL, Passport JWT, bcryptjs, class-validator, `@nestjs/schedule` |
| Payments | FlameFlick Wallet (simulated credits in PostgreSQL) and Razorpay Orders API plus Checkout.js (optional) |
| Mobile | Flutter 3 / Dart (prototype) |
| Tooling | Jest and React Testing Library, ts-jest, Python `unittest`, ESLint, Docker and Docker Compose, GitHub Actions |
| Hosting (suggested) | Vercel (kiosk frontend), any container host (API), any managed PostgreSQL, the kiosk PC itself (gesture server) |

## 7. What each technology does

- **OpenCV** reads frames from the webcam, mirrors them, draws the hand skeleton and finger count, and encodes JPEGs for the preview stream.
- **MediaPipe Hands** finds 21 landmarks per hand. FlameFlick supports both the older `mp.solutions.hands` API and the newer Tasks `HandLandmarker` (MediaPipe 0.10.30 and later ship only the latter, which needs the `hand_landmarker.task` model file).
- **`gesture_engine.py`** turns landmarks into a finger count. Its thumb test uses distance from the wrist, so it works for left and right hands. Per-finger hysteresis stops a half-raised finger from making the count flicker, and a debouncer turns the per-frame counts into clean, rate-limited events.
- **`websockets`** pushes gesture events to the kiosk page. A small **HTTP server** provides `/stream` (MJPEG), `/snapshot.jpg` and `/health`.
- **Next.js** serves the kiosk UI. Every page is statically optimised; data comes from the API at runtime, or from the bundled catalogue offline.
- **React context** keeps shared state: authentication and API reachability (`AuthContext`), cart and promo (`CartContext`), wallet (`WalletContext`) and theme.
- **Tailwind CSS** is available for utility classes. Most styling is the custom FlameFlick design system: a deep indigo "night counter" base (or a clean near-white light theme), a flame gradient for the brand and primary actions, and a cool periwinkle "smoke" colour for everything gesture-related.
- **NestJS** structures the API into modules (auth, users/wallet, vendors, menu, orders, payments, pickup, settlements, nutrition, health, cron). Guards enforce JWT and roles; pipes validate and whitelist every request body.
- **Prisma** defines the schema, generates a typed client and manages migrations (`prisma/migrations`).
- **PostgreSQL** stores users, vendors, menu items, orders, wallet transactions, settlements and the food log.
- **JWT and Passport** carry identity. The role is re-read from the database on every request, so demoting a user takes effect immediately.
- **bcryptjs** hashes passwords. It is pure JavaScript, so there is no native build step.
- **Razorpay** takes real payments when keys are set. The secret stays on the server; the browser only receives the public key ID and an order ID, and the server verifies the payment signature with HMAC-SHA256 using a constant-time comparison.
- **Docker Compose** runs PostgreSQL, the API and the kiosk locally. **GitHub Actions** runs type checks, tests and builds on every push.

## 8. System architecture

```mermaid
flowchart LR
    subgraph Kiosk["Kiosk machine"]
        CAM[(Webcam)] --> CV["cv-backend/cv_server.py<br/>OpenCV + MediaPipe"]
        CV -- "WebSocket :8765<br/>gesture events" --> UI
        CV -- "HTTP :8766<br/>/stream MJPEG, /health" --> UI
        UI["Browser<br/>FlameFlick kiosk (Next.js)"]
    end
    UI -- "HTTPS REST + JWT<br/>/api/*" --> API["FlameFlick API<br/>NestJS"]
    API -- Prisma --> DB[(PostgreSQL)]
    API -- "Orders API, signature check" --> RZP["Razorpay (optional)"]
    UI -. "Checkout.js (optional)" .-> RZP
    STAFF["Vendor / admin browser"] -- "REST + JWT" --> API
    MOB["Flutter app (prototype)"] -. REST .-> API
```

- The gesture server runs **on the kiosk itself**, because it needs the camera. The browser talks to it over `127.0.0.1`, so camera frames never leave the machine.
- The kiosk frontend is a static Next.js app that can be hosted anywhere. It needs only the API URL.
- The API is stateless (JWT) apart from PostgreSQL, so it can scale horizontally. Run the nightly settlement job on one replica only (`SETTLEMENT_CRON=off` on the others).

## 9. Application workflow

```mermaid
sequenceDiagram
    actor C as Customer
    participant K as Kiosk UI
    participant A as API
    participant V as Vendor panel
    C->>K: Browse, add items (touch or gestures)
    K->>A: POST /orders {items, promoCode}
    A->>A: Re-price from DB, check promo, compute fee and tax
    A-->>K: order (PLACED, pickupCode)
    K->>A: POST /payments/demo-wallet {orderId}
    A->>A: Debit wallet atomically, mark PAID and CONFIRMED, log nutrition
    A-->>K: paid order
    K-->>C: QR code + 6-digit pickup code
    V->>A: GET /vendors/:id/orders (polls)
    V->>A: PATCH status PREPARING, then READY
    K->>A: GET /orders/mine (polls) and shows progress
    C->>V: Shows code at counter
    V->>A: POST /pickup/scan {orderId, pickupCode}
    A-->>V: COMPLETED
```

Order states follow a fixed state machine (`src/utils/order-status.ts`):

```mermaid
stateDiagram-v2
    [*] --> PLACED
    PLACED --> CONFIRMED: payment succeeded
    PLACED --> CANCELLED
    CONFIRMED --> PREPARING
    CONFIRMED --> CANCELLED: refund if paid
    PREPARING --> READY
    READY --> COMPLETED: pickup code verified
```

## 10. Frontend and backend communication

- All calls go through `platform/frontend/lib/api.ts` to `${NEXT_PUBLIC_API_URL}/api/...`. It has an 8-second timeout, sends JSON and adds `Authorization: Bearer <jwt>` when signed in. API errors are shown as readable messages.
- `AuthContext` checks `GET /api/health` every 30 seconds. The kiosk is in **live mode** when the API is reachable *and* a user is signed in; otherwise it is in **offline demo mode**. A badge in the top bar shows which mode is active.
- In live mode, prices, promos, totals, wallet balance and order state all come from the API. In demo mode the kiosk uses the same pricing rules (`lib/pricing.ts` mirrors `src/utils/pricing.ts`) on the bundled catalogue and stores orders and the wallet in `localStorage`.
- The catalogue (`GET /vendors`, `GET /menu`) is public, so guests see the live menu too, and the kiosk falls back to `data/catalog.json` if the API is unavailable.
- CORS is restricted to the origins in `CORS_ORIGINS`.

Main endpoints (all under `/api`):

| Method and path | Auth | Purpose |
| --- | --- | --- |
| `GET /health` | – | API and database status, enabled payment methods |
| `POST /auth/register`, `POST /auth/login` | – | Create a customer account or sign in; returns JWT |
| `POST /auth/register/vendor` | – | Create a vendor account and its outlet (status PENDING); returns JWT |
| `GET /users/me`, `PATCH /users/me`, `POST /users/me/password` | user | Profile, edit name and phone, change password |
| `GET /users/me/wallet`, `POST /users/me/wallet/top-up` | user | Wallet balance and history, add demo credits |
| `GET /vendors`, `GET /vendors/:id`, `GET /vendors/:id/menu`, `GET /menu` | – | Catalogue (approved outlets only) |
| `POST /orders/quote` | – | Price a cart without creating an order |
| `POST /orders`, `GET /orders/mine`, `GET /orders/:id`, `POST /orders/:id/cancel` | user | Orders |
| `GET /payments/config` | – | Which payment methods are available |
| `POST /payments/demo-wallet` | user | Pay with simulated credits |
| `POST /payments/razorpay/order`, `POST /payments/razorpay/verify`, `POST /payments/failed` | user | Razorpay flow |
| `GET /vendors/mine` | vendor | Own outlet in any status, with every menu item |
| `GET /vendors/:id/orders`, `PATCH /vendors/orders/:orderId/status`, `PATCH /vendors/:id` | vendor (own outlet) / admin | Orders and outlet settings |
| `POST /menu`, `PATCH /menu/:id` | vendor (own outlet) / admin | Add and edit menu items |
| `GET /vendors/admin/all`, `GET /vendors/admin/:id`, `PATCH /vendors/:id/status` | admin | Outlet list and approvals |
| `POST /pickup/scan` | vendor / admin | Verify pickup code and complete order |
| `GET /menu/top-selling`, `GET /settlements`, `POST /settlements/run`, `GET /users` | admin | Admin dashboard |
| `GET /nutrition/me?date=`, `GET /nutrition/me/weekly` | user | Nutrition summary |

## 11. Computer vision workflow

```mermaid
flowchart TD
    A[Camera frame] --> B[Mirror + RGB convert]
    B --> C{MediaPipe API}
    C -- "Solutions (older versions)" --> D[21 hand landmarks]
    C -- "Tasks HandLandmarker" --> D
    D --> E[FingerCounter: tips vs joints,<br/>thumb by distance, per-finger hysteresis]
    E --> F[GestureDebouncer]
    F -- "same count for 6 frames,<br/>0.7 s cooldown, 1.6 s repeat,<br/>0.9 s hold for open palm" --> G[Event: fingers + action]
    G --> H[WebSocket broadcast to kiosk]
    D --> P[PointerTracker: palm centre,<br/>One Euro smoothing, fist = click]
    P -- "every frame: pointer x, y<br/>on fist: click" --> H
    D --> I[Draw skeleton + count] --> J[JPEG] --> K[MJPEG /stream]
```

- One camera thread captures frames, no matter how many browsers are connected. If the camera disappears it retries every few seconds and reports the reason on `/health`.
- Events are JSON:
  - finger counts: `{"type":"gesture","gesture":"3","fingers":3,"action":"SELECT","source":"camera","ts":...}`;
  - cursor, every frame while a hand is visible: `{"type":"pointer","hand":true,"inside":true,"x":0.42,"y":0.61,"closed":false}` (x and y are 0–1 of the screen);
  - fist click: `{"type":"click","x":0.42,"y":0.61,"source":"camera","ts":...}`;
  - status (`type: "status"`) when a client connects.
- In pointer mode the browser's `components/HandCursor.tsx` glides a cursor to each position (so a 10 fps camera still looks smooth), highlights the control under it, clicks it on a fist and handles edge scrolling. Finger-count events are ignored in this mode.
- In the browser, `hooks/useGestureNav.ts` maps actions to the page. It finds focusable targets (links, buttons, inputs not marked `data-gesture-ignore`), highlights one, presses it on SELECT, and uses `data-gesture-confirm` (main action) and `data-cart-line` / `data-gesture-remove` (cart lines) to decide what CONFIRM and BACK do.

## 12. Database architecture

```mermaid
erDiagram
    USER ||--o{ ORDER : places
    USER ||--o{ WALLET_TRANSACTION : has
    USER ||--o{ FOOD_LOG : logs
    VENDOR ||--o{ USER : "staff (role VENDOR)"
    VENDOR ||--o{ MENU_ITEM : sells
    VENDOR ||--o{ SETTLEMENT : "is paid by"
    ORDER ||--|{ ORDER_ITEM : contains
    MENU_ITEM ||--o{ ORDER_ITEM : "appears in"
    VENDOR ||--o{ ORDER_ITEM : fulfils
    MENU_ITEM ||--o{ FOOD_LOG : ""
    USER { uuid id string email string password_hash enum role decimal wallet_balance string vendor_id }
    VENDOR { string id string name string outlet_code bool is_open decimal commission_percent }
    MENU_ITEM { string id string vendor_id decimal price int calories bool is_available }
    ORDER { uuid id decimal subtotal decimal discount decimal platform_fee decimal tax decimal total_amount enum payment_status enum order_status string pickup_code }
    ORDER_ITEM { uuid id int quantity decimal item_price }
    WALLET_TRANSACTION { uuid id enum type decimal amount decimal balance }
    SETTLEMENT { uuid id date period_start date period_end decimal total_sales decimal commission decimal payout_amount }
```

- Money columns are `DECIMAL(10,2)`. Order items store the price at the time of the order.
- Settlements are unique per vendor and period, so re-running a period never creates duplicates.
- The schema is in `platform/backend/prisma/schema.prisma`, the initial migration in `prisma/migrations/`, and sample data in `prisma/catalog.json` + `prisma/seed.ts`.

## 13. Authentication workflow

```mermaid
sequenceDiagram
    participant K as Kiosk
    participant A as API
    participant D as DB
    K->>A: POST /auth/login {email, password}
    A->>D: find user by email
    A->>A: bcrypt.compare
    A-->>K: {access_token (JWT, 7 days), user}
    K->>A: GET /orders/mine (Authorization: Bearer ...)
    A->>A: verify JWT signature and expiry
    A->>D: load user, read current role
    A-->>K: data (or 401 / 403)
```

- `POST /auth/register` always creates a `CUSTOMER`. Extra fields such as `role` are rejected, so nobody can sign themselves up as an admin.
- `POST /auth/register/vendor` creates a `VENDOR` linked to a new outlet with status `PENDING` and ordering closed. Until an admin sets the outlet to `ACTIVE`, it is left out of every public catalogue route and cannot receive orders or open for ordering. Rejecting or suspending an outlet hides it again and closes it.
- Admin accounts are created by the seed or by an operator in the database.
- Changing a password requires the current password.
- `JWT_SECRET` must be at least 32 characters in production. The API refuses to start otherwise.
- Vendors can only act on orders and settings of their own outlet. Admins can act on all outlets.
- The kiosk keeps the token in `localStorage`. On a shared kiosk, sign out after each order (Profile → Sign out), or use guest mode.

## 14. Payment workflow

**FlameFlick Wallet (default, simulated).** Credits are *not money*: they are numbers in the database for demos and pilots. Paying debits the balance with a single conditional update (`balance >= total`) inside a transaction, so two simultaneous payments can't overdraw it. Cancelling a paid order refunds the credits. Top-ups are limited to 1,000 credits each and a 5,000 balance. Every screen that shows credits labels them as demo credits.

**Razorpay (optional).**

```mermaid
sequenceDiagram
    participant K as Kiosk
    participant A as API
    participant R as Razorpay
    K->>A: POST /orders
    K->>A: POST /payments/razorpay/order {orderId}
    A->>R: create order (amount from DB, key secret on server)
    A-->>K: {keyId, razorpayOrderId, amount}
    K->>R: Checkout.js dialog
    R-->>K: payment_id + signature
    K->>A: POST /payments/razorpay/verify
    A->>A: HMAC-SHA256(order_id|payment_id, secret), constant-time compare
    A-->>K: order PAID / CONFIRMED
    Note over K,A: Dialog closed or payment failed → POST /payments/failed
```

Razorpay is only offered when `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` are set on the API. Use test keys (`rzp_test_…`) until you are ready to take real payments. There is no Razorpay webhook handler yet (see [limitations](#26-known-limitations)).

## 15. Project directory structure

```
FlameFlick/
├── README.md                 ← this file
├── LICENSE
├── .env.example              ← gesture-server variables + pointers to the other env files
├── .gitignore
├── .github/workflows/ci.yml  ← type checks, tests and builds
├── docs/
│   ├── architecture.md
│   ├── setup-guide.md
│   ├── flameflick-explained.md ← presentation guide: stack, workflows, why no real money yet
│   ├── technology-guide.md   ← every technology, its role and how it fits in
│   └── handoff-prompt.md     ← brief for whoever continues the project
├── cv-backend/               ← gesture server (Python)
│   ├── cv_server.py          ← camera thread, WebSocket, MJPEG/health HTTP server, --simulate
│   ├── gesture_engine.py     ← finger counting, gesture → action, debouncer
│   ├── download_model.py     ← fetches models/hand_landmarker.task
│   ├── requirements.txt
│   └── tests/test_gesture_engine.py
└── platform/
    ├── frontend/             ← kiosk (Next.js)
    │   ├── pages/            ← index, vendor/[id], item/[id], cart, checkout, orders, wallet,
    │   │                       nutrition, profile, login, register, vendor-panel, admin, 404
    │   ├── components/       ← AppShell, Logo, VendorCard, ItemCard, CartGroup, BillSummary,
    │   │                       PickupModal, Modal, CameraDock, HandCursor, GestureGuide, StaffGate,
    │   │                       AuthLayout, AccountForms, MenuItemForm, VendorApprovals, ...
    │   ├── contexts/         ← Auth, Cart, Wallet, Theme, Gesture
    │   ├── hooks/            ← useCatalog, useGestureNav
    │   ├── lib/              ← api, pricing, cart, gestures, catalog, storage, localOrders, config
    │   ├── data/catalog.json ← bundled sample catalogue (copy of backend/prisma/catalog.json)
    │   ├── fonts/            ← bundled Bricolage Grotesque and Figtree (OFL)
    │   ├── styles/globals.css
    │   └── __tests__/
    ├── backend/              ← API (NestJS)
    │   ├── prisma/           ← schema.prisma, migrations/, seed.ts, catalog.json
    │   └── src/
    │       ├── common/       ← JWT/roles guards, serializers
    │       ├── modules/      ← auth, users (+wallet), vendors, menu, orders, payments,
    │       │                   pickup, settlements, nutrition, health
    │       ├── cron/         ← nightly settlements
    │       └── utils/        ← pricing, commission, order-status (+ specs)
    ├── mobile/               ← Flutter companion app (prototype)
    ├── infra/                ← Dockerfile.backend, Dockerfile.frontend, docker-compose.yml
    └── scripts/              ← setup_cloud_db.ps1, setup_local_db.ps1, start_local.ps1 (Windows), run_local.sh, sync_catalog.sh
```

## 16. Prerequisites

| Tool | Version | Needed for |
| --- | --- | --- |
| Node.js | 20 LTS or newer | frontend, backend |
| npm | 10+ | frontend, backend |
| PostgreSQL | 14+ (Docker image `postgres:16-alpine` works) | backend |
| Python | 3.10–3.13 (MediaPipe has no wheels for newer versions yet) | gesture server |
| Webcam | any UVC camera, 640×480 or better | gesture server (not needed with `--simulate`) |
| Docker + Compose | optional | one-command local stack |
| Flutter SDK | 3.x, optional | mobile prototype |

## 17. Installation

```bash
git clone <your-fork-url> FlameFlick
cd FlameFlick

# API
cd platform/backend && npm install && cd ../..

# Kiosk
cd platform/frontend && npm install && cd ../..

# Gesture server (use a virtual environment)
cd cv-backend
python -m venv .venv
# Windows: .venv\Scripts\activate     macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
python download_model.py      # needed for MediaPipe 0.10.30+ (about 8 MB, from Google's model storage)
cd ..
```

## 18. Environment configuration

Each service has its own example file. Copy it and edit the copy; the copies are git-ignored.

| File | Copy to | Required values |
| --- | --- | --- |
| `platform/backend/.env.example` | `platform/backend/.env` | `DATABASE_URL`, `JWT_SECRET` (32+ chars in production), `CORS_ORIGINS` |
| `platform/frontend/.env.example` | `platform/frontend/.env.local` | `NEXT_PUBLIC_API_URL` (leave empty for offline demo mode) |
| `.env.example` (root) | your shell or a service manager | optional `FLAMEFLICK_CV_*` overrides for the gesture server |

API variables:

| Variable | Default | Notes |
| --- | --- | --- |
| `DATABASE_URL` | – | PostgreSQL connection string |
| `JWT_SECRET` | dev fallback | **Required** in production. Generate with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `JWT_EXPIRES_IN` | `7d` | Token lifetime |
| `PORT` | `3001` | |
| `CORS_ORIGINS` | `http://localhost:3000` | Comma-separated kiosk and staff origins |
| `PLATFORM_FEE`, `TAX_PERCENT` | `2`, `5` | Keep in sync with the frontend's `NEXT_PUBLIC_PLATFORM_FEE` / `NEXT_PUBLIC_TAX_PERCENT` |
| `PAYMENT_CURRENCY` | `INR` | Sent to Razorpay |
| `DEMO_SIGNUP_CREDITS` | `500` | Simulated credits for new accounts |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | empty | Optional. Empty means demo wallet only |
| `SEED_DEMO_PASSWORD` | `flameflick-demo` | Password for the three seeded demo accounts |
| `SETTLEMENT_CRON` | `on` | Set `off` on all but one API replica |

Frontend variables are all `NEXT_PUBLIC_*`, which means they are **built into the browser bundle**. Never put secrets in them. Razorpay's secret is only ever read by the API.

## 19. Database setup

**Free hosted PostgreSQL (nothing to install, can be shared by a team):** create a free database at a provider such as [Neon](https://neon.tech), copy its connection string, and run this from the FlameFlick folder. It asks for the connection string (hidden while pasted), adjusts it for Prisma, writes `platform/backend/.env`, checks the connection, creates the tables and loads the sample data if the database is empty:

```powershell
powershell -ExecutionPolicy Bypass -File platform\scripts\setup_cloud_db.ps1
```

See [docs/setup-guide.md](docs/setup-guide.md#free-hosted-postgresql-neon) for the step-by-step version.

**Windows with PostgreSQL already installed:** run this once from the FlameFlick folder. It asks for your `postgres` password, creates a separate `flameflick` role and database (stored on another drive through a tablespace, default `D:\FlameFlickData\postgres`), writes `platform/backend/.env` and `platform/frontend/.env.local`, creates the tables and loads the sample data:

```powershell
powershell -ExecutionPolicy Bypass -File platform\scripts\setup_local_db.ps1
```

Then start the API, the kiosk and the gesture server in their own windows with `powershell -ExecutionPolicy Bypass -File platform\scripts\start_local.ps1`. See [docs/setup-guide.md](docs/setup-guide.md#windows-use-the-postgresql-you-already-have) for options.

With Docker:

```bash
cd platform/infra
docker compose up -d postgres          # PostgreSQL on localhost:5433, user/db "flameflick"
```

Or create a database yourself and put its URL in `platform/backend/.env`. Then:

```bash
cd platform/backend
npx prisma migrate deploy              # creates the tables from prisma/migrations
npx prisma db seed                     # optional: 6 sample vendors, 29 items, 3 demo accounts
```

The seed **deletes existing data** and refuses to run when `NODE_ENV=production` unless `ALLOW_PRODUCTION_SEED=true` is set. Demo accounts (password: `SEED_DEMO_PASSWORD`, default `flameflick-demo`): `customer@flameflick.test`, `vendor@flameflick.test` (manages *Campus Café*) and `admin@flameflick.test`.

When you change `schema.prisma`, create a migration with `npx prisma migrate dev --name <change>`.

## 20. Starting the backend

```bash
cd platform/backend
npm run start:dev                      # watch mode on http://localhost:3001
# production:
npm run build && npm run start:prod
```

Check it: `curl http://localhost:3001/api/health` should return `"status":"ok"` and `"database":"ok"`.

## 21. Starting the frontend

```bash
cd platform/frontend
cp .env.example .env.local             # set NEXT_PUBLIC_API_URL, or leave it empty for offline demo mode
npm run dev                            # http://localhost:3000
# production:
npm run build && npm start
```

For an actual kiosk, open the page full-screen in a Chromium-based browser in kiosk mode, for example `chrome --kiosk http://localhost:3000`.

## 22. Starting the computer vision server

```bash
cd cv-backend
# activate the virtual environment first
python cv_server.py                    # WebSocket ws://127.0.0.1:8765, preview http://127.0.0.1:8766/stream
python cv_server.py --simulate         # no camera: type 0–5 + Enter to send gestures
python cv_server.py --camera 1 --voice # second camera, spoken feedback (pip install pyttsx3)
python cv_server.py --help             # all options (debounce timings, ports, model path, …)
```

Then click **Use gestures** in the kiosk. The camera dock shows the preview and connection state. Every option can also be set with an environment variable, for example `FLAMEFLICK_CV_CAMERA_INDEX=1` or `FLAMEFLICK_CV_COOLDOWN=1.0` (see `.env.example`).

## 23. Testing

```bash
# Backend: unit tests (pricing, promos, order state machine, cart normalisation, Razorpay signature,
# customer and vendor sign-up, password change)
cd platform/backend && npm test && npm run typecheck

# Frontend: component and logic tests, lint, type check, production build
cd platform/frontend && npm test && npm run lint && npm run typecheck && npm run build

# Gesture engine: finger counting, mapping, debouncing
cd cv-backend && python -m unittest discover -s tests
```

Manual checks:
- Run the gesture server with `--simulate` and enable gestures in the kiosk. With the hand cursor, type `p 0.5 0.4` to move the cursor and `c` to click; with finger counts, type `2`, `3` and `5` and watch the highlight move, select and confirm.
- Without the server, press **Alt+1 … Alt+5** and **Alt+0** in the kiosk with gestures enabled.

## 24. Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| Camera dock says *Gesture server offline* | The server isn't running, or `NEXT_PUBLIC_GESTURE_WS_URL` / `NEXT_PUBLIC_CAMERA_URL` point elsewhere. Start `python cv_server.py`. |
| `/health` reports *Hand model not found* | MediaPipe 0.10.30+ needs the model: run `python download_model.py`, or pass `--model <path>`. |
| `/health` reports a camera error | Another app holds the camera, or the index is wrong. Close other apps or try `--camera 1`. On macOS, grant camera access to the terminal. |
| `pip install mediapipe` fails | Your Python is too new. Use 3.10–3.13. |
| Hand cursor can't reach an edge, or moves too fast | Widen or narrow the mapped area with `--pointer-region x0,y0,x1,y1` (smaller area = less hand movement needed). |
| Fist clicks too easily or too slowly | Raise or lower `--click-frames` (default 2 camera frames). |
| Gestures fire twice, too slowly, or a held count flickers | Tune `--hysteresis` (higher = steadier), `--stable-frames`, `--cooldown`, `--repeat` and `--confirm-hold`. Light the face of the hand evenly and keep the background plain. |
| Kiosk shows *Demo mode* although the API runs | Not signed in (live mode needs an account), `NEXT_PUBLIC_API_URL` is wrong, or CORS blocks the origin. Add the kiosk URL to `CORS_ORIGINS`. |
| `P1001: Can't reach database server` | PostgreSQL isn't running or `DATABASE_URL` is wrong. |
| API exits with a `JWT_SECRET` error | In production the secret must be 32+ characters. |
| Razorpay option missing at checkout | Keys aren't set on the API, or you're not signed in (Razorpay is live-mode only). |
| Prices differ between cart and order | The API is authoritative. Keep `PLATFORM_FEE` / `TAX_PERCENT` and the frontend's `NEXT_PUBLIC_*` copies equal. |

## 25. Deployment

**Step-by-step guide for free hosting (Neon + Render + Vercel): [docs/deployment.md](docs/deployment.md).** It uses `render.yaml` for the API and `platform/scripts/setup_production_db.ps1`, which prepares a separate production database and gives the seeded accounts a new random password instead of the public demo one.

FlameFlick has three deployable parts plus a database. Each needs its own environment variables.

1. **Database.** Use any managed PostgreSQL (Neon, Railway, Render, AWS RDS, Azure, Cloud SQL, …). Run `npx prisma migrate deploy` against it from CI or a one-off job. Don't run the seed in production unless you want the sample data.
2. **API.** Run it as a long-lived Node process or container. The provided `platform/infra/Dockerfile.backend` builds it and applies migrations on start. It suits Render, Railway, Fly.io, AWS ECS/App Runner, Azure Container Apps or a VM. The settlement cron needs a persistent process, so serverless functions are not a good fit. Set `DATABASE_URL`, a strong `JWT_SECRET`, `NODE_ENV=production`, `CORS_ORIGINS=https://<your-kiosk-domain>`, `TRUST_PROXY` (the number of proxies in front of it, `1` on Render) and, optionally, Razorpay keys.
3. **Kiosk frontend.** Deploy `platform/frontend` to Vercel (set *Root Directory* to `platform/frontend`) or build `Dockerfile.frontend`. Set `NEXT_PUBLIC_API_URL=https://<your-api-domain>` **before building**, because the value is compiled in.
4. **Gesture server.** It **cannot run on Vercel or any serverless platform**: it needs the kiosk's camera. Install it on each kiosk PC and start it at login (Task Scheduler on Windows, a systemd user service on Linux, a LaunchAgent on macOS). Keep it bound to `127.0.0.1`.

Notes for production:
- The webcam is read by the Python server, not the browser, so the page needs no camera permission.
- A kiosk page served over HTTPS connects to `ws://127.0.0.1:8765` and loads `http://127.0.0.1:8766`. Chromium-based browsers treat `127.0.0.1` as a trustworthy origin and allow this; other browsers may block it as mixed content, so test with the browser you will actually deploy.
- Use real HTTPS for the API and frontend, rotate `JWT_SECRET` if it ever leaks, and use Razorpay live keys only after testing with test keys.
- GitHub Actions (`.github/workflows/ci.yml`) runs type checks, tests and builds. Render and Vercel redeploy on every push to `main`.
- Sign-in, sign-up and password changes are rate limited (`@nestjs/throttler`): 10 attempts per account and 60 per address every 5 minutes for sign-in, 5 per email and 30 per address every 10 minutes for sign-up, 5 password changes per account every 15 minutes. The counters live in memory, so several API instances need a shared store such as Redis.

**Live deployment (pilot):** kiosk at https://flame-flick.vercel.app, API at https://flameflick-api.onrender.com/api/health (Render free plan: the first request after 15 idle minutes takes about a minute). Checked after deployment: health and database, CORS, customer sign-up, ordering and wallet payment, cancel and refund, the demo password being refused, and the sign-in rate limit. Gestures from a kiosk PC against the hosted site have not been tried yet.

## 26. Known limitations

- **Simulated wallet.** FlameFlick Wallet credits have no monetary value. Real payments need Razorpay keys.
- **Card/UPI refunds are manual.** Cancelling a paid Razorpay order is refused by the API; staff refund it from the Razorpay dashboard. Demo-wallet orders are refunded automatically.
- **No Razorpay webhook.** Payments are confirmed by the browser calling `/payments/razorpay/verify`. If the kiosk loses connection right after paying, the order stays unpaid until handled manually. Add a webhook before taking real money at scale.
- **Gesture recognition was tested on one laptop webcam (about 10 fps), with one person, in daylight.** All six finger-count gestures and the hand cursor were tried live. Other cameras, lighting, skin tones and distances may need tuning (`--hysteresis`, `--stable-frames`).
- **One hand at a time.** The tracker follows a single hand. Gestures from bystanders in view can interfere, so place the camera to frame only the person at the kiosk.
- **Shared-kiosk sessions.** A signed-in session stays until **Sign out**. There is no automatic idle sign-out yet.
- **Mobile app is a prototype.** `platform/mobile` has the screens and an API client matching the real endpoints, but the screens still use sample data and were not built or tested here (no Flutter SDK was available).
- **No email verification or password reset.** Anyone can create a customer or vendor account with any email address. Vendor outlets need admin approval before customers see them, but the email itself is never confirmed.
- **Rate limits are per instance.** They are kept in memory, reset when the API restarts and are not shared between instances.
- **Images are links.** Vendors add dish and cover images by URL; there is no upload or image hosting.
- **Nutrition values are approximate** sample data, not medical advice.
- **Images** in the sample catalogue load from Unsplash. Host your own images for offline kiosks.

## 27. Future improvements

- Razorpay webhooks and automatic reconciliation of pending payments.
- An idle timer that clears the cart and signs out after inactivity.
- Server-sent events or WebSockets for order status instead of polling.
- Voice prompts in the browser and more gestures (swipe, thumbs up).
- Multi-hand handling that picks the nearest hand.
- Email verification and password reset by email.
- Image upload for menu items and outlet covers.
- An operator console for vendors, kiosks and accounts.
- Wire the Flutter app to the API and add push notifications when an order is ready.
- Internationalisation and currency configuration beyond the symbol.

## 28. License

FlameFlick is released under the [MIT License](LICENSE). Third-party packages keep their own licenses. Sample images come from Unsplash under the Unsplash License.
