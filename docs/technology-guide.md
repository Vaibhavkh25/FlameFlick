# FlameFlick technology guide

This guide explains every technology FlameFlick uses: what it is, what job it does in this project, where to find it in the code and why it was chosen. It also walks through the main algorithms and the life of one order, so you can explain how the whole system works from start to finish.

Related documents: [README](../README.md) for features and commands, [setup-guide.md](setup-guide.md) for installation, [architecture.md](architecture.md) for design decisions.

---

## Contents

1. [The big picture](#1-the-big-picture)
2. [The life of one order](#2-the-life-of-one-order)
3. [Gesture server technologies (Python)](#3-gesture-server-technologies-python)
4. [Kiosk frontend technologies (Next.js)](#4-kiosk-frontend-technologies-nextjs)
5. [API technologies (NestJS)](#5-api-technologies-nestjs)
6. [Database (PostgreSQL and Prisma)](#6-database-postgresql-and-prisma)
7. [Payments](#7-payments)
8. [Mobile companion app (Flutter)](#8-mobile-companion-app-flutter)
9. [Testing, quality and delivery tools](#9-testing-quality-and-delivery-tools)
10. [Key algorithms explained](#10-key-algorithms-explained)
11. [Security measures and where they live](#11-security-measures-and-where-they-live)
12. [How the parts talk to each other](#12-how-the-parts-talk-to-each-other)
13. [Questions you might be asked](#13-questions-you-might-be-asked)
14. [Glossary](#14-glossary)

---

## 1. The big picture

FlameFlick is three programs and a database working together:

```mermaid
flowchart LR
    Cam[(Webcam)] --> CV
    subgraph KioskPC["Kiosk PC"]
        CV["Gesture server<br/>Python + OpenCV + MediaPipe"]
        UI["Kiosk web app<br/>Next.js + React in a browser"]
        CV -- "WebSocket :8765<br/>cursor, clicks, gestures" --> UI
        CV -- "HTTP :8766<br/>camera preview" --> UI
    end
    UI -- "HTTPS REST /api<br/>JSON + JWT" --> API["Ordering API<br/>NestJS + TypeScript"]
    API -- "Prisma ORM" --> DB[(PostgreSQL)]
    API -. optional .-> RZP[Razorpay]
```

| Program | Language | Runs where | Its one job |
| --- | --- | --- | --- |
| Gesture server (`cv-backend/`) | Python | On each kiosk PC, next to the webcam | Turn camera frames into "cursor is here" and "the user clicked" messages |
| Kiosk web app (`platform/frontend/`) | TypeScript (React) | In the kiosk's browser; files can be hosted anywhere | Show the menu, cart, checkout, orders, vendor and admin screens |
| Ordering API (`platform/backend/`) | TypeScript (Node.js) | On a server or container | Own the data and the rules: accounts, prices, orders, payments, approvals |
| Database | SQL | Managed service or container | Store everything permanently |

Why split it this way?

- **Camera frames never leave the kiosk.** Hand tracking runs locally; only small messages such as `{"type":"click","x":0.42,"y":0.61}` reach the browser.
- **The browser is never trusted with money.** The API recalculates every price and checks every permission, whatever the browser sends.
- **Each part can be replaced or scaled on its own.** Many kiosks can share one API and one database.
- **The kiosk still works without the API.** If the API is unreachable, the kiosk switches to offline demo mode with a bundled sample menu, so a demo never breaks.

---

## 2. The life of one order

Follow one customer from walking up to the kiosk to collecting their food. Each step names the technology doing the work.

1. **The customer raises a hand.** The webcam captures frames. **OpenCV** reads each frame in the gesture server and mirrors it so moving right moves the cursor right.
2. **The hand is found.** **MediaPipe HandLandmarker** returns 21 points (landmarks) on the hand: wrist, knuckles, finger joints and fingertips.
3. **The landmarks become a cursor.** `PointerTracker` in `gesture_engine.py` takes the centre of the palm, maps the middle part of the camera image to the whole screen, and smooths it with a **One Euro filter** (section 10).
4. **The position is sent to the browser.** The **websockets** library pushes `{"type":"pointer","x":…,"y":…}` about 10–30 times a second over a WebSocket.
5. **The cursor moves on screen.** In the kiosk, `useGestureNav` receives the message and `HandCursor.tsx` glides the on-screen ring there with `requestAnimationFrame`. It uses `document.elementFromPoint` to find and highlight the button underneath.
6. **The customer makes a fist.** `PointerTracker` sees all four fingers folded for two frames and sends `{"type":"click"}`. `HandCursor` clicks the highlighted button: for example **Add** on a dish.
7. **The cart updates.** `CartContext` (**React Context**) adds the line and saves the cart to **localStorage**, so a page reload doesn't lose it.
8. **Checkout.** The kiosk calls `POST /api/orders` with the item IDs and quantities only, plus a **JWT** proving who the customer is.
9. **The API checks and prices the order.** **NestJS** runs the request through a **ValidationPipe** (`class-validator`), the **JwtAuthGuard** (Passport) and then `OrdersService`. It loads current prices from **PostgreSQL** through **Prisma**, recalculates the bill with `utils/pricing.ts`, checks every outlet is approved and open, and stores the order with a random 6-digit pickup code (Node's `crypto.randomInt`).
10. **Payment.**
    - With the **FlameFlick Wallet** (simulated credits), the API debits the balance in a database transaction that cannot go below zero.
    - With **Razorpay**, the API creates a Razorpay order, the browser opens **Razorpay Checkout.js**, and the API verifies the payment signature with **HMAC-SHA256**.
11. **The vendor sees it.** The vendor panel polls `GET /vendors/:id/orders` every 8 seconds. The vendor clicks **Start preparing**, then **Mark ready**. Each step is checked against the order state machine (`utils/order-status.ts`).
12. **Pickup.** The customer shows the **QR code** (drawn by `qrcode.react`) or reads out the code. The vendor scans or types it; `POST /pickup/scan` compares it in constant time and marks the order **COMPLETED**.
13. **Afterwards.** The nutrition page sums calories from the food log. At 01:00 each night the **@nestjs/schedule** cron job calculates each vendor's commission and payout for the previous day.

---

## 3. Gesture server technologies (Python)

Folder: `cv-backend/`. Main files: `cv_server.py` (camera, servers, threads) and `gesture_engine.py` (pure logic, unit-tested).

### Python 3.10–3.13

- **What:** A general-purpose programming language with excellent computer-vision libraries.
- **Role here:** Runs the whole gesture server.
- **Why:** MediaPipe and OpenCV are first-class in Python. Python 3.14+ is not supported yet only because MediaPipe has no wheels for it.

### OpenCV (`opencv-contrib-python`)

- **What:** The most widely used open-source computer-vision library.
- **Role here:**
  - Opens the webcam (`cv2.VideoCapture`) and reads frames.
  - Mirrors each frame (`cv2.flip`) so the screen behaves like a mirror.
  - Converts BGR to RGB for MediaPipe.
  - Draws the hand skeleton, palm marker and status text onto the preview (`cv2.line`, `cv2.circle`, `cv2.putText`).
  - Encodes the annotated frame as JPEG (`cv2.imencode`) for the live preview.
- **Where:** `CameraWorker` in `cv_server.py`.
- **Note:** Only the `contrib` package is installed, because MediaPipe depends on it and having two `cv2` packages installed causes conflicts.

### MediaPipe Hands (HandLandmarker)

- **What:** Google's on-device machine-learning library. Its hand model finds 21 3D landmarks per hand in real time on an ordinary CPU.
- **Role here:** The "eyes" of the system. Every frame goes in, and 21 `(x, y, z)` points come out, normalised to 0–1 of the image size.
- **Where:** `HandTracker` in `cv_server.py`. It supports two backends:
  - the older Solutions API (`mp.solutions.hands`);
  - the newer **Tasks API** (`HandLandmarker` in `VIDEO` mode), which needs the model file `models/hand_landmarker.task` (about 7.8 MB, fetched by `download_model.py`).
- **Why:** It runs at 10–30 frames per second on a laptop CPU with no GPU and no training on our side.

The 21 landmarks (numbers used in the code):

```
        8   12  16  20      fingertips
        |   |   |   |
        7   11  15  19
        6   10  14  18      PIP joints (middle knuckles)
   4    5---9---13--17      MCP joints (base knuckles)
   3   /
   2  /
   1 /
    0                       wrist
```

### NumPy

- **What:** Fast arrays and maths for Python.
- **Role here:** Builds the placeholder image shown while the camera is unavailable, and is used by OpenCV and MediaPipe for image data.

### websockets

- **What:** A Python library for the WebSocket protocol: a connection that stays open so the server can push messages instantly.
- **Role here:** Port **8765**. It pushes `pointer`, `click`, `gesture` and `status` messages to every connected kiosk tab. New tabs immediately receive the current status.
- **Why not plain HTTP?** Ordinary HTTP only answers when the browser asks. A cursor needs the server to push 10–30 updates per second with minimal delay.

### Python standard library: `http.server`, `threading`, `asyncio`, `queue`, `argparse`

- **`http.server` (ThreadingHTTPServer), port 8766:**
  - `/stream`: the live preview as **MJPEG** (a never-ending HTTP response of JPEG frames, which an `<img>` tag can display directly);
  - `/snapshot.jpg`: one frame;
  - `/health`: JSON status, including whether the camera is working and the fps.
- **`threading`:** the camera loop runs in its own thread, so slow frames never block the network servers. Only one thread opens the camera, however many browser tabs connect.
- **`asyncio`:** runs the WebSocket server. A thread-safe `queue.Queue` carries events from the camera thread to the async broadcaster.
- **`argparse`:** command-line options such as:
  - `--simulate` (type gestures instead of using a camera);
  - `--pointer-region` (which part of the camera image maps to the screen);
  - `--click-frames` (how many fist frames make a click);
  - `--hysteresis` (finger-state margin);
  - `--camera` (which webcam to use).
  - Each has an environment-variable equivalent.

### pyttsx3 (optional)

- **What:** Offline text-to-speech.
- **Role here:** With `--voice`, the server speaks the action ("Next", "Select"). It is optional and not installed by default.

### `gesture_engine.py`: the project's own logic

This file contains no camera or network code, so every rule can be unit-tested with made-up landmarks:

| Piece | Job |
| --- | --- |
| `finger_scores` / `count_fingers` | Decide which fingers are raised, from landmark distances |
| `FingerCounter` | Adds hysteresis so a half-raised finger doesn't flicker |
| `GestureDebouncer` | Turns per-frame finger counts into clean, rate-limited events (finger-count mode) |
| `OneEuroFilter` | Smooths the cursor without making it feel laggy |
| `PointerTracker` | Palm to screen mapping, fist click detection, resting-hand detection |

Section 10 explains each algorithm.

---

## 4. Kiosk frontend technologies (Next.js)

Folder: `platform/frontend/`.

### TypeScript

- **What:** JavaScript with types. The compiler catches mistakes such as a misspelt field or a missing argument before the code runs.
- **Role here:** The kiosk and the API are both written in TypeScript. Shapes such as `User`, `MenuItem` and `PointerMessage` are typed, so the two sides agree on the data.

### React 18

- **What:** A library for building user interfaces from components: small functions that return what should be on screen for the current state.
- **Role here:** Every screen and widget is a component: `VendorCard`, `ItemCard`, `CartGroup`, `HandCursor`, `MenuItemForm` and so on. When state changes, React updates only the parts of the page that changed.
- **Hooks used:**
  - `useState` (local state);
  - `useEffect` (side effects such as timers and WebSockets);
  - `useCallback` and `useRef` (stable functions and mutable values);
  - `useContext` (shared state).

### Next.js 14 (pages router)

- **What:** A framework on top of React that adds file-based routing, an optimised production build, code splitting and font optimisation.
- **Role here:**
  - Each file in `pages/` is a screen: `index.tsx` is `/`, `register.tsx` is `/register`, `vendor/[id].tsx` is `/vendor/<any id>`.
  - `_app.tsx` wraps every page with the shared providers and the gesture layer.
  - `npm run build` produces static, pre-rendered pages that any static host or `next start` can serve.
- **`next/font/local`:** loads the two typefaces from `platform/frontend/fonts/` (bundled .woff2 files, SIL Open Font License). The build and the running kiosk never contact Google Fonts, so building works offline, in CI sandboxes and on restricted networks.
  - **Bricolage Grotesque** for headings.
  - **Figtree** for body text.

### React Context: shared state without a state library

| Context | File | What it holds |
| --- | --- | --- |
| `AuthContext` | `contexts/AuthContext.tsx` | Signed-in user, token, whether the API is reachable (checked every 30 s), and login, register, vendor register, profile update and password change |
| `CartContext` | `contexts/CartContext.tsx` | Cart lines, promo code, totals; saved to localStorage and synced across tabs |
| `WalletContext` | `contexts/WalletContext.tsx` | Wallet balance and history, from the API or from localStorage in demo mode |
| `ThemeContext` | `contexts/ThemeContext.tsx` | Dark or light theme |
| `GestureContext` | `contexts/GestureContext.tsx` | Gestures on or off, and the style (hand cursor or finger counts) |

### Custom hooks

- **`useCatalog`** loads vendors and the menu from the API, or falls back to the bundled `data/catalog.json`.
- **`useGestureNav`** opens the WebSocket to the gesture server and reconnects with exponential back-off (1 s up to 15 s). It then:
  - forwards cursor messages to `HandCursor`;
  - in finger-count mode, moves a highlight through the clickable elements.

### Browser APIs used directly

| API | Used for |
| --- | --- |
| `fetch` with `AbortController` | Calls to the REST API with an 8-second timeout (`lib/api.ts`) |
| `WebSocket` | Live messages from the gesture server |
| `localStorage` | Cart, theme, gesture settings, session token and, in demo mode, wallet and orders |
| `requestAnimationFrame` | Smooth cursor animation at the screen's refresh rate |
| `document.elementFromPoint` | Find the button under the hand cursor |
| `CustomEvent` | `flameflick:pointer` events from `useGestureNav` to `HandCursor` |
| `matchMedia('(prefers-reduced-motion)')` | Respect users who turn animations off |

### CSS design system plus Tailwind CSS

- **`styles/globals.css`** is a hand-written design system built on **CSS custom properties** (variables):
  - **Dark theme:** deep indigo surfaces (`--char` #13131d, `--surface` #1e1f2e), so food photos and the flame accent carry the colour.
  - **Light theme:** near-white base (#f6f6fb) with white cards.
  - **`--flame`** gradient (#ff5d2a to #ffb547): only for the brand and primary actions, so the main button on every screen is obvious.
  - **`--smoke`** (periwinkle): everything that belongs to the gesture layer (the camera dock, the hand cursor), so users can tell "the camera is doing this" apart from the rest of the UI.
  - **`--leaf` and `--chili`:** veg and non-veg markers, success and error messages.
  - Switching theme just changes `data-theme` on `<html>`; every colour follows.
- **Tailwind CSS** (with PostCSS and Autoprefixer) is available for small utility classes such as `hidden sm:inline`. Most styling is in the design system.
- **Accessibility built in:**
  - visible keyboard focus rings;
  - large touch targets (44–56 px);
  - `role` and `aria-*` attributes on switches, tabs, radio groups and dialogs;
  - reduced-motion rules.

### qrcode.react

- **What:** A small React component that draws a QR code as SVG.
- **Role here:** The pickup QR code. It encodes `<orderId>|<pickupCode>`, which a vendor's scanner can paste straight into the vendor panel.

### Razorpay Checkout.js (loaded only when needed)

- **What:** Razorpay's payment pop-up for cards, UPI and wallets.
- **Role here:** Loaded from `checkout.razorpay.com` on the checkout page only when the API reports Razorpay is enabled. The browser receives only the public key ID and a Razorpay order ID, never the secret.

### Offline demo mode

When `NEXT_PUBLIC_API_URL` is empty, the API is unreachable, or nobody is signed in:
- the menu comes from `data/catalog.json`;
- prices come from `lib/pricing.ts` (a copy of the API's rules);
- the wallet starts at 500 simulated credits;
- orders are stored in this browser, and their status advances on a timer.

This keeps demos working without a server.

---

## 5. API technologies (NestJS)

Folder: `platform/backend/`.

### Node.js 20

- **What:** A JavaScript runtime for servers.
- **Role here:** Runs the API. Its built-in `crypto` module generates pickup codes (`randomInt`) and verifies Razorpay signatures (`createHmac`, `timingSafeEqual`).

### NestJS 10

- **What:** A structured framework for Node.js servers, inspired by Angular. It organises code into **modules**, **controllers** (HTTP routes), **services** (business logic), **guards** (who may call a route) and **pipes** (input validation), connected through **dependency injection**.
- **Role here:** Each business area is a module in `src/modules/`:

| Module | Routes it owns |
| --- | --- |
| `auth` | Customer sign-up, vendor sign-up, login |
| `users` | Profile, profile edit, password change, wallet, admin user list |
| `vendors` | Public catalogue, the vendor's own outlet, outlet settings, outlet orders, admin approvals |
| `menu` | Public menu, add and edit dishes, top sellers |
| `orders` | Quote, create, list, detail, cancel with refund |
| `payments` | Wallet payment, Razorpay order and verification |
| `pickup` | Verify the pickup code and complete the order |
| `settlements` | Commission and payout per vendor and period |
| `nutrition` | Daily and weekly nutrition totals |
| `health` | Liveness and database check |

- **Request pipeline** (every request goes through these steps in order):
  1. **CORS:** only origins listed in `CORS_ORIGINS` may call the API from a browser.
  2. **ValidationPipe** with `whitelist` and `forbidNonWhitelisted`: unknown fields are rejected. So a customer cannot sneak `"role": "ADMIN"` into sign-up, or `"price": 1` into an order.
  3. **JwtAuthGuard:** checks the `Authorization: Bearer <token>` header.
  4. **RolesGuard:** checks `@Roles('VENDOR', 'ADMIN')` and similar.
  5. **Controller, then service:** the actual work.

### class-validator and class-transformer

- **What:** Decorators that describe valid input, such as `@IsEmail()`, `@MinLength(8)` and `@IsIn([...])`.
- **Role here:** Every request body has a DTO (data transfer object) class, for example `RegisterVendorDto` and `CreateMenuItemDto`. `@Transform` trims and lower-cases emails so `Asha@Example.com ` and `asha@example.com` are the same account.

### Passport and JSON Web Tokens (`@nestjs/passport`, `passport-jwt`, `@nestjs/jwt`)

- **What:** A **JWT** is a signed string holding claims (here the user's id, email and role). Anyone can read it, but only the server, which knows `JWT_SECRET`, can create a valid one. **Passport** is the authentication middleware that checks it.
- **Role here:**
  - Login and sign-up return a token valid for 7 days (`JWT_EXPIRES_IN`).
  - The kiosk sends it with every request.
  - `JwtStrategy` re-reads the user from the database on each request. A changed role or a deleted account takes effect immediately, instead of when the token expires.
- **Production safety:** the API refuses to start in production unless `JWT_SECRET` is at least 32 characters.

### bcryptjs

- **What:** A password-hashing function, slow on purpose and salted, so stolen hashes are very hard to reverse.
- **Role here:**
  - Hashes passwords at sign-up and password change (cost factor 10).
  - Compares them at login and when changing a password.
- **Why the JS version?** It needs no native compilation, so `npm install` works on every OS and in slim Docker images.

### @nestjs/throttler

- **What:** Rate limiting for NestJS routes: it counts requests and answers `429 Too Many Requests` once a limit is reached.
- **Role here:** Protects sign-in, both sign-up routes and password change (`src/common/rate-limit.ts`). Two counters run side by side:
  - **per account** (the email being signed in to, or the signed-in user), so one account's password can't be guessed quickly from anywhere;
  - **per network address**, kept generous because a kiosk sends every customer's sign-up from the same address.
- **Why it matters:** Without it, a script could try thousands of passwords a minute. With it, each account gets 10 sign-in attempts per 5 minutes.
- **Behind a proxy:** On Render the API sees the proxy's address, so `TRUST_PROXY=1` tells Express to read the visitor's address from `X-Forwarded-For`.

### @nestjs/schedule

- **What:** Cron-style scheduled jobs inside NestJS.
- **Role here:** `SettlementCronService` runs yesterday's settlements at 01:00 every night. Set `SETTLEMENT_CRON=off` to disable it.

### RxJS and reflect-metadata

- Internal dependencies of NestJS. RxJS powers its event streams, and reflect-metadata lets decorators such as `@Roles()` store information that guards read later. FlameFlick doesn't use them directly.

---

## 6. Database (PostgreSQL and Prisma)

### PostgreSQL 16

- **What:** A reliable open-source relational database with transactions, constraints and enums.
- **Role here:** Stores users, vendors (outlets), menu items, orders and their lines, wallet transactions, settlements and the food log.
- **Features relied on:**
  - **transactions**, so a payment and its ledger entry are saved together or not at all;
  - **unique constraints**: one account per email, one settlement per vendor and period;
  - **enums** for statuses;
  - **`DECIMAL`** for money, so ₹0.10 + ₹0.20 is exactly ₹0.30.

### Prisma 5

- **What:** A TypeScript ORM (object-relational mapper). You describe tables in `schema.prisma`; Prisma generates a fully typed client and manages migrations.
- **Role here:**
  - `prisma/schema.prisma` is the single source of truth for the data model.
  - `prisma/migrations/` holds the SQL history:
    - `20261206022516_init`: the initial schema;
    - `20261206120000_vendor_signup`: adds the `PENDING` outlet status.
  - `prisma/seed.ts` loads the sample catalogue (`catalog.json`) and three demo accounts.
  - Code calls methods such as `prisma.order.findMany({ where: …, include: … })` and gets typed results; misspelt fields fail at compile time.

### Data model

```mermaid
erDiagram
    User ||--o{ Order : places
    User ||--o{ WalletTransaction : has
    User ||--o{ FoodLog : logs
    Vendor ||--o{ User : "staff (vendorId)"
    Vendor ||--o{ MenuItem : sells
    Vendor ||--o{ Settlement : "is paid by"
    Order ||--|{ OrderItem : contains
    MenuItem ||--o{ OrderItem : "ordered as"
    Vendor ||--o{ OrderItem : fulfils
```

| Table | Key columns | Notes |
| --- | --- | --- |
| `users` | email (unique), password_hash, role (CUSTOMER / VENDOR / ADMIN), wallet_balance, vendor_id | A vendor's staff account points to its outlet |
| `vendors` | name, outlet_code (unique), status (PENDING / ACTIVE / INACTIVE / SUSPENDED), is_open, commission_percent | Only ACTIVE outlets are public |
| `menu_items` | vendor_id, price, category, is_veg, is_available, calories and macros | Hidden items stay in the table |
| `orders` | subtotal, discount, platform_fee, tax, total_amount, payment_status, order_status, pickup_code | Every price component is stored |
| `order_items` | order_id, menu_item_id, vendor_id, quantity, item_price | Price at the time of the order |
| `wallet_transactions` | type, amount (+/−), balance after | A full ledger of the simulated wallet |
| `settlements` | vendor_id, period, total_sales, commission, payout_amount | Unique per vendor and period |
| `food_log` | user_id, menu_item_id, calories, macros | Feeds the nutrition page |

---

## 7. Payments

### FlameFlick Wallet (simulated)

- Credits with **no real value**, so the whole flow can be demonstrated without real money.
- New customers start with credits (`DEMO_SIGNUP_CREDITS`, default 500) and can add more from the Wallet page.
- **Safe against double spending:** the debit is one SQL `UPDATE … WHERE wallet_balance >= amount` inside a transaction. If two payments race, the second one finds no matching row and fails cleanly.
- Cancelling a paid wallet order refunds it automatically.

### Razorpay (optional, real payments)

- Turned on only when `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` are set on the API.
- **Flow:**
  1. The API creates a Razorpay order for the server-calculated total.
  2. The browser opens Checkout.js.
  3. Razorpay returns a payment ID and a signature.
  4. The API recomputes `HMAC-SHA256(order_id|payment_id, secret)` and compares it with `timingSafeEqual`. Only a match marks the order paid.
- The secret never reaches the browser.
- Card and UPI refunds are done by staff from the Razorpay dashboard, so the API refuses to cancel those orders.

---

## 8. Mobile companion app (Flutter)

- **Flutter 3 / Dart:** Google's toolkit for building Android and iOS apps from one codebase.
- **`http`:** REST calls. **`provider`:** state management.
- **Status:** a prototype. The screens and an API client that matches the real endpoints are written (`platform/mobile/lib`), but the screens still use sample data and the app hasn't been built or tested here.

---

## 9. Testing, quality and delivery tools

| Tool | What it does here |
| --- | --- |
| **Jest** | Test runner for the API and the kiosk |
| **ts-jest** | Lets Jest run TypeScript API tests directly |
| **React Testing Library** + **jsdom** | Renders React components in a simulated browser and checks what a user would see (`__tests__/`) |
| **Python `unittest`** | Tests for finger counting, hysteresis, debouncing and the pointer tracker (`cv-backend/tests/`) |
| **ESLint** (`eslint-config-next`) | Catches common React and Next.js mistakes |
| **`tsc --noEmit`** | Type-checks both TypeScript projects without building them |
| **Docker** | `Dockerfile.backend` and `Dockerfile.frontend` package the API and the kiosk as images |
| **Docker Compose** | `docker-compose.yml` starts PostgreSQL 16, the API and the kiosk together |
| **Render** (`render.yaml`) | Free hosting for the API container, built from `Dockerfile.backend`; redeploys on every push |
| **Vercel** | Free hosting for the kiosk website (`platform/frontend`); redeploys on every push |
| **GitHub Actions** | `.github/workflows/ci.yml` runs on every push: type checks, all test suites, migrations and seed against a real PostgreSQL, the production build, a catalogue-sync check, and both Docker builds |
| **npm** and **pip + venv** | Package managers for the JavaScript and Python parts; the venv keeps Python packages separate from the system |

What the tests cover:

- **API:**
  - pricing and promos;
  - the order state machine;
  - cart normalisation;
  - Razorpay signature checks;
  - customer sign-up never creating an admin;
  - vendor sign-up creating a pending outlet;
  - duplicate email handling;
  - outlet-code retry;
  - password change;
  - rate limiting (the 11th sign-in attempt for one account is refused).
- **Kiosk:**
  - bill display and item cards;
  - nutrition chart and cart logic;
  - gesture message parsing;
  - hand cursor hit-testing;
  - where each role is sent after sign-in;
  - the open-redirect guard.
- **Gesture engine:**
  - finger counting for both hands;
  - hysteresis and debouncing;
  - cursor mapping and smoothing;
  - fist clicks;
  - resting-hand handling.

---

## 10. Key algorithms explained

### 10.1 Is a finger raised?

For the index, middle, ring and little fingers:

```
score = distance(wrist, fingertip) / distance(wrist, PIP joint)
raised if score > 1.1
```

A straight finger's tip is much farther from the wrist than its middle knuckle; a curled finger's tip comes back towards the palm. Using **distances instead of raw y-coordinates** means a tilted hand is still read correctly.

**Thumb:** raised when its tip is well away from the index knuckle (more than 0.55 × the palm size) and farther from the little-finger knuckle than its own joint is. This works for left and right hands, mirrored or not.

### 10.2 Hysteresis: why a finger doesn't flicker

A half-raised finger can score 0.99 in one frame and 1.01 in the next, so the count would flicker. `FingerCounter` remembers each finger's last state:

- a folded finger must score above **1 + 0.08** to become raised;
- a raised finger must drop below **1 − 0.08** to become folded.

Between those two values it keeps its previous state. This is the same idea as a thermostat that switches on at 19 °C and off at 21 °C.

### 10.3 Hand cursor: from palm to screen

1. **Palm centre:** the average of the wrist and the four base knuckles (landmarks 0, 5, 9, 13, 17). These points barely move when you make a fist, so the cursor doesn't jump when you click.
2. **Region mapping:** the user can't comfortably reach the edges of the camera image, so only a central rectangle (default x 0.2–0.8, y 0.15–0.7) is mapped to the full screen:

   ```
   screen_x = clamp((palm_x - 0.2) / (0.8 - 0.2), 0, 1)
   ```

3. **Resting hand:** if the palm is more than 8% outside that rectangle (for example, a hand lowered to the counter), the tracker reports `inside: false`. The cursor is hidden and clicks are ignored.

### 10.4 One Euro filter: smooth but responsive

A plain average removes jitter but makes the cursor lag. The **One Euro filter** (Casiez et al., 2012) changes its smoothing with speed:

```
cutoff = min_cutoff + beta × |speed|
alpha  = 1 / (1 + 1 / (2π × cutoff × dt))
smoothed = alpha × raw + (1 − alpha) × previous
```

- When the hand is still, the cutoff is low, so jitter is removed.
- When the hand moves fast, the cutoff rises, so the cursor keeps up.
- FlameFlick uses `min_cutoff = 1.5` and `beta = 0.8`.
- The browser then glides the drawn cursor towards each new position every animation frame, so even a 10 fps camera looks smooth.

### 10.5 Fist click

- **Click condition:** all four fingers (not the thumb) folded for **2 consecutive frames** (`--click-frames`). The thumb is ignored because people tuck it in differently.
- **Click position:** the position from **two frames before** the fist closed. Closing the hand shifts the palm slightly, and this makes the click land on what the user was pointing at.
- **One click per fist:** the hand must **open again** before the next click, and there is a 0.35 s minimum gap. Holding a fist never repeats clicks.

### 10.6 Debouncer (finger-count mode)

- **Stability:** a count must be stable for **6 frames** before it fires.
- **Rate limit:** there is a **0.7 s** gap between any two events.
- **Repeat:** a held gesture repeats every **1.6 s**.
- **Confirm:** an open palm (confirm) must be held **0.9 s**.
- **Reset:** when the hand leaves, the state resets.

### 10.7 Pricing (server-side, `utils/pricing.ts`)

```
subtotal  = Σ price × quantity
discount  = promo (FLAME10: 10% up to 50; WELCOME25: 25 off a subtotal of 150+)
taxable   = subtotal − discount
tax       = taxable × TAX_PERCENT (default 5%)
total     = taxable + PLATFORM_FEE (default 2) + tax      (all rounded to 2 decimals)
```

The kiosk has a copy only for display and offline mode; the API's result is the one that counts.

### 10.8 Commission and payouts

- When an order spans several vendors, the promo discount is **split in proportion to each vendor's subtotal**. Any rounding remainder goes to the largest vendor, so the shares always add up exactly.
- Each vendor's commission is `subtotal × commission_percent`.
- The payout is what is left.
- A unique index on `(vendor, period start, period end)` makes re-running a settlement safe.

### 10.9 Order state machine

```
PLACED ──pay──▶ CONFIRMED ──vendor──▶ PREPARING ──vendor──▶ READY ──pickup scan──▶ COMPLETED
   └──────────────┴──▶ CANCELLED (customer, before preparation starts)
```

Any other transition is rejected with an error.

### 10.10 Accounts and outlet approval

```
Customer sign-up ──▶ CUSTOMER account (+ welcome credits) ──▶ can order straight away

Vendor sign-up ──▶ VENDOR account + outlet (PENDING, closed)
                      │  vendor can sign in and build the menu
                      ▼
               admin clicks Approve ──▶ ACTIVE ──▶ vendor clicks "Open for orders" ──▶ visible to customers
               admin clicks Reject / Suspend ──▶ SUSPENDED (hidden, closed)
```

---

## 11. Security measures and where they live

| Risk | Protection | Code |
| --- | --- | --- |
| Someone signs up as an admin | Sign-up DTOs have no `role` field and unknown fields are rejected; customer sign-up hard-codes `CUSTOMER` | `auth.dto.ts`, `auth.service.ts`, `main.ts` |
| A fake vendor appears to customers | New outlets are `PENDING`; public routes show only `ACTIVE` outlets; orders from non-active outlets are refused | `vendors.service.ts`, `menu.service.ts`, `orders.service.ts` |
| A vendor edits another outlet | `assertVendorAccess` and menu ownership checks | `vendors.controller.ts`, `menu.controller.ts` |
| The browser changes a price | The API ignores client totals and recalculates from the database | `orders.service.ts`, `utils/pricing.ts` |
| Stolen password database | bcrypt hashes; passwords are never returned by any route | `auth.service.ts`, `users.service.ts` |
| Password change by someone at an unattended kiosk | Requires the current password | `users.service.ts` |
| Guessing passwords by trying many | Rate limits per account and per address on sign-in, sign-up and password change | `common/rate-limit.ts` |
| Guessing which emails have accounts | Login gives the same error for an unknown email and a wrong password | `auth.service.ts` |
| Forged tokens | JWT signature check; strong secret enforced in production | `common/auth.ts` |
| Public demo password on the live site | Production is seeded with a new random password, on a database separate from development | `scripts/setup_production_db.ps1` |
| Spending the same credits twice | Conditional `UPDATE` inside a transaction | `wallet.service.ts` |
| Fake payment confirmation | HMAC-SHA256 signature check with constant-time comparison | `razorpay.client.ts` |
| Guessing pickup codes | `crypto.randomInt` codes, constant-time comparison | `orders.service.ts`, `pickup.service.ts` |
| Redirect to another site after sign-in | `safeNext` allows only same-site paths | `components/AuthLayout.tsx` |
| Other websites calling the API | CORS allow-list | `main.ts` |
| Camera privacy | The gesture server binds to `127.0.0.1`; frames never leave the kiosk | `cv_server.py` |
| Secrets in the frontend | Only `NEXT_PUBLIC_*` values reach the browser, and none of them are secrets | `lib/config.ts` |

---

## 12. How the parts talk to each other

| From → To | Protocol | Format | Example |
| --- | --- | --- | --- |
| Gesture server → kiosk | WebSocket `ws://127.0.0.1:8765` | JSON | `{"type":"pointer","hand":true,"inside":true,"x":0.41,"y":0.63,"closed":false}` |
| Gesture server → kiosk | HTTP `http://127.0.0.1:8766/stream` | MJPEG | Camera preview in the dock |
| Kiosk → API | HTTPS REST `/api/...` | JSON + `Authorization: Bearer <JWT>` | `POST /api/orders {"items":[{"menuItemId":"…","quantity":2}],"promoCode":"FLAME10"}` |
| API → database | PostgreSQL protocol (through Prisma) | SQL | `SELECT … FROM menu_items WHERE …` |
| API → Razorpay | HTTPS | JSON, Basic auth with the key pair | Create a Razorpay order |
| Kiosk → Razorpay | Checkout.js pop-up | – | Customer pays by card or UPI |

---

## 13. Questions you might be asked

**Why not run hand tracking in the browser?**
Python gives direct, reliable access to the webcam, the full MediaPipe and OpenCV toolset, and a tested gesture engine. The kiosk page stays light, and one camera process can serve any number of tabs. A browser version of MediaPipe exists and is a possible future option.

**How accurate is the gesture recognition?**
MediaPipe gives the landmarks; FlameFlick's own rules decide fingers and clicks. It was tested live on one laptop webcam at about 10 fps, with one person, in daylight. Other cameras, lighting and distances may need the tuning options (`--pointer-region`, `--click-frames`, `--hysteresis`).

**What stops accidental clicks?**
Four fingers must stay folded for two frames, the hand must reopen before the next click, there is a 0.35 s gap, and a hand resting outside the tracked area can't click at all.

**What happens if the server is down?**
The kiosk detects it (a health check every 30 seconds) and switches to offline demo mode with the bundled menu, local wallet and local orders.

**Why NestJS and not plain Express?**
Large APIs need structure. NestJS gives modules, dependency injection, guards for roles and validation pipes out of the box. These are exactly the cross-cutting rules this project needs everywhere.

**Why Prisma?**
Typed queries catch mistakes at compile time, the schema file documents the database, and migrations are versioned with the code.

**Why PostgreSQL rather than MongoDB?**
Orders, payments and ledgers are relational and need transactions and exact decimals. PostgreSQL is built for that.

**How does a vendor join?**
They pick **Vendor** on the sign-up page and enter their outlet details. The outlet is created as pending and hidden. An admin reviews it on the dashboard and approves it, and the vendor then opens for orders.

**Can a customer make themselves an admin?**
No. Sign-up rejects any `role` field and always creates a customer. Roles are re-read from the database on every request.

**Is the wallet real money?**
No. It's simulated credits for demonstrations. Real payments go through Razorpay when keys are configured.

**How is the code tested?**
Unit tests in three languages run in CI on every push, together with type checks, lint, a production build, real database migrations and Docker builds. The sign-up and approval flow was also exercised end to end against a running API and database.

---

## 14. Glossary

| Term | Meaning |
| --- | --- |
| **Landmark** | One of the 21 points MediaPipe finds on a hand |
| **PIP / MCP joint** | Middle knuckle / base knuckle of a finger |
| **Hysteresis** | Using two thresholds (on and off) so a value near the limit doesn't flicker |
| **One Euro filter** | A speed-adaptive smoothing filter for noisy pointer input |
| **Debounce** | Ignore rapid repeats so one action produces one event |
| **WebSocket** | A long-lived two-way connection between browser and server |
| **MJPEG** | Video sent as a stream of JPEG images over HTTP |
| **REST API** | An HTTP interface where URLs name resources and methods (GET, POST, PATCH) act on them |
| **JWT** | JSON Web Token: a signed token that proves who the user is |
| **DTO** | Data transfer object: a class describing the allowed shape of a request |
| **Guard** | NestJS code that decides whether a request may reach a route |
| **ORM** | Object-relational mapper: code objects in, SQL out |
| **Migration** | A versioned change to the database structure |
| **Transaction** | A group of database changes that succeed or fail together |
| **HMAC** | A keyed hash used to prove a message came from someone holding the secret |
| **CORS** | Browser rule controlling which websites may call an API |
| **Context (React)** | Shared state that any component can read without passing props through every level |
| **Hook (React)** | A function such as `useState` or `useEffect` that adds state or side effects to a component |
| **Outlet** | One vendor's counter or shop; `vendors` table row |
| **Settlement** | The calculation of what each vendor earned and is owed for a period |
