# FlameFlick explained: technology, workflow and payments

A guide for presenting FlameFlick and answering questions about it. It covers:

- every technology in the project, and what it contributes;
- how the parts work together, step by step;
- why real money is not taken yet.

For deeper detail on any single technology or algorithm, see [technology-guide.md](technology-guide.md).

---

## 1. FlameFlick in one paragraph

FlameFlick is a **touchless food-ordering kiosk** for shared venues such as campuses, office parks and hospitals. A customer stands in front of a screen and either taps it or **controls it with their hand in the air**: a webcam follows the palm to move a cursor, and closing the hand into a fist clicks. They browse several food outlets, put dishes from different outlets into **one cart**, pay, and get a **pickup code and QR code**. Each outlet sees its orders on a **vendor panel**. An **admin** approves new outlets and oversees payouts.

---

## 2. The system at a glance

```mermaid
flowchart LR
    Cam[(Webcam)] --> CV
    subgraph KioskPC["Kiosk PC (at the venue)"]
        CV["Gesture server<br/>Python · OpenCV · MediaPipe"]
        Browser["Chrome showing the kiosk website"]
        CV -- "WebSocket :8765<br/>cursor + clicks" --> Browser
        CV -- "HTTP :8766<br/>camera preview" --> Browser
    end
    Browser -- "loads pages from" --> Vercel["Kiosk website<br/>Next.js on Vercel"]
    Browser -- "HTTPS JSON + JWT" --> API["Ordering API<br/>NestJS on Render"]
    API -- "Prisma" --> DB[(PostgreSQL on Neon)]
    API -. "only if keys are set" .-> RZP[Razorpay]
```

FlameFlick is four parts. Each has one job:

| Part | Folder | Runs on | Its job |
| --- | --- | --- | --- |
| **Gesture server** | `cv-backend/` | The kiosk PC, next to the webcam | Turns camera frames into "cursor here" and "click" messages |
| **Kiosk website** | `platform/frontend/` | Hosted on Vercel, shown in the kiosk's browser | Every screen: menu, cart, checkout, orders, wallet, vendor panel, admin |
| **Ordering API** | `platform/backend/` | Hosted on Render (a container) | Owns the rules and the data: accounts, prices, orders, payments, approvals |
| **Database** | `platform/backend/prisma/` | Hosted on Neon (PostgreSQL) | Stores everything permanently |

A fifth part, a **Flutter mobile app** (`platform/mobile/`), is a prototype and isn't used yet.

**Why split it like this?**

- **Privacy:** camera images never leave the kiosk. Only tiny messages like `{"type":"click"}` reach the browser.
- **Security:** the browser is never trusted with prices or permissions. The API recalculates and checks everything.
- **Scale:** many kiosks can share one API and one database.
- **Reliability:** if the API can't be reached, the kiosk switches to an offline demo mode, so a demonstration never breaks.

---

## 3. Every technology and its contribution

### 3.1 Gesture server (Python, on the kiosk PC)

| Technology | What it is | What it contributes to FlameFlick |
| --- | --- | --- |
| **Python 3.10–3.13** | Programming language | Runs the whole gesture pipeline. Chosen because the best computer-vision libraries are in Python. |
| **OpenCV** | Computer-vision library | Opens the webcam, reads frames, mirrors them (so moving right moves the cursor right), draws the preview overlay and encodes preview images. |
| **MediaPipe HandLandmarker** | Google's hand-tracking model | Finds the hand in each frame and returns **21 landmarks** (wrist, knuckles, finger joints, fingertips). Everything gesture-related is built on these points. |
| **NumPy** | Fast number arrays | Holds the frames and landmark coordinates that OpenCV and MediaPipe exchange. |
| **websockets** | WebSocket server library | Pushes cursor positions and clicks to the browser 10–30 times a second over a permanently open connection (port 8765). |
| **`http.server`** (standard library) | Small web server | Serves `/health` (is the camera working?) and `/stream`, the live camera preview the kiosk shows in its corner (port 8766). |
| **threading, asyncio, queue** (standard library) | Running several things at once | The camera loop, the WebSocket server and the preview server run side by side without blocking each other. |
| **`gesture_engine.py`** | The project's own logic | Decides whether each finger is raised, turns the palm position into a smooth cursor (**One Euro filter**), detects a **fist click**, and scrolls when the cursor rests near the screen edge. It has no camera code, so it is fully unit-tested. |
| **pyttsx3** (optional) | Text-to-speech | Can read prompts aloud. Off by default. |

### 3.2 Kiosk website (TypeScript, hosted on Vercel)

| Technology | What it is | What it contributes |
| --- | --- | --- |
| **TypeScript** | JavaScript with types | Catches mistakes (a wrong field name, a missing value) before the code runs. Used for both the website and the API. |
| **React 18** | UI library | Builds every screen from reusable components (dish card, cart line, hand cursor, modal…). Re-draws only what changed. |
| **Next.js 14** (pages router) | React framework | One file per page in `pages/` becomes a URL (`/cart`, `/checkout`, `/vendor-panel`…). Builds an optimised site and handles fonts and images. |
| **React Context** | Shared state built into React | `AuthContext` (who is signed in), `CartContext` (the cart, saved in the browser), `ThemeContext` (dark or light) and the gesture state, available to every page. |
| **Custom hooks** (`useGestureNav`…) | Reusable React logic | Connects to the gesture server, reconnects if it drops, and turns its messages into cursor moves and clicks. |
| **`HandCursor.tsx`** | The project's own component | Draws the on-screen hand cursor, finds the button under it with `document.elementFromPoint`, highlights it, and clicks it when a fist is made. |
| **CSS design system + Tailwind CSS** | Styling | `styles/globals.css` defines the colours (flame orange, smoke blue, leaf green), spacing and both themes. Tailwind adds small utility classes. Buttons are at least 44 px so they are easy to hit with a hand cursor. |
| **next/font/local** | Font loading | Serves the two typefaces (Bricolage Grotesque for headings, Figtree for text) from the project itself, so the build never depends on Google Fonts being reachable. |
| **qrcode.react** | QR code drawing | Draws the pickup QR code after payment. |
| **localStorage** (browser) | Storage in the browser | Keeps the cart, the sign-in token, the theme and the gesture settings across page reloads. |
| **Offline demo mode** | The project's own fallback | If the API is unreachable, the kiosk uses a bundled menu and simulated orders, so it can always be demonstrated. |
| **Razorpay Checkout.js** | Razorpay's payment window | Loaded only when real payments are switched on (see section 6). Off today. |

### 3.3 Ordering API (TypeScript, hosted on Render)

| Technology | What it is | What it contributes |
| --- | --- | --- |
| **Node.js 20** | JavaScript runtime for servers | Runs the API. |
| **NestJS 10** | Server framework | Organises the API into modules (auth, users, vendors, menu, orders, payments, pickup, settlements, nutrition, health). Each has a **controller** (the URLs) and a **service** (the rules). |
| **class-validator** | Input checking | Every request body is checked against a class (DTO). Unknown fields are **rejected**, which is how sign-up stops anyone from sending `"role": "ADMIN"`. |
| **Passport + JWT** | Sign-in tokens | After sign-in the API issues a signed token. Each later request carries it, and the API knows who is asking without storing sessions. |
| **bcryptjs** | Password hashing | Stores passwords as slow, salted hashes, so even a stolen database doesn't reveal them. |
| **@nestjs/throttler** | Rate limiting | Limits sign-in, sign-up and password-change attempts: 10 sign-in attempts per account every 5 minutes. This blocks password guessing. |
| **@nestjs/schedule** | Scheduled jobs | Every night at 01:00, calculates each outlet's commission and payout for the previous day. |
| **Prisma 5** | Database toolkit (ORM) | Describes all tables in one file (`schema.prisma`), generates type-safe database code, and applies **migrations** (versioned table changes) in order. |
| **crypto** (Node built-in) | Secure randomness and hashing | Random 6-digit pickup codes, constant-time code comparison, and the HMAC signature check for Razorpay. |

### 3.4 Database

| Technology | What it is | What it contributes |
| --- | --- | --- |
| **PostgreSQL** | Relational database | Stores users, outlets, menu items, orders, order items, wallet transactions, settlements and food logs. **Transactions** make "debit the wallet and mark the order paid" happen completely or not at all. |
| **Neon** | Hosted PostgreSQL | Runs the database in the cloud with nothing to install. Two **branches** keep data apart: the default branch for development and `live` for the deployed site. |

### 3.5 Hosting, delivery and quality

| Technology | What it contributes |
| --- | --- |
| **Vercel** | Hosts the kiosk website at `https://flame-flick.vercel.app` and rebuilds it on every push to GitHub. |
| **Render** + **`render.yaml`** | Runs the API as a container at `https://flameflick-api.onrender.com`. `render.yaml` describes the service, so setting it up takes a few clicks. |
| **Docker** | `Dockerfile.backend` packages the API with everything it needs; Render builds and runs it. `docker-compose.yml` can run the whole stack on one machine. |
| **Git + GitHub** | Version history and the shared copy of the code. |
| **GitHub Actions** (CI) | On every push: type checks, all tests, a test database with migrations and sample data, the production build and the Docker builds. Only if **all** pass does it tell Render to redeploy the API. |
| **Jest**, **React Testing Library**, **Python unittest** | Automated tests: 37 for the API, 26 for the kiosk, 26 for the gesture engine. |
| **ESLint**, **tsc** | Catch code mistakes and type errors before anything runs. |
| **PowerShell scripts** (`platform/scripts/`) | One-command setup: local or cloud development database, the production database (with a fresh random admin password), and starting everything on Windows. |

---

## 4. Workflows

### 4.1 A customer orders without touching the screen

```mermaid
sequenceDiagram
    participant C as Customer
    participant G as Gesture server
    participant K as Kiosk website
    participant A as API
    participant D as Database
    C->>G: raises a hand in front of the webcam
    G->>K: {"type":"pointer","x":0.42,"y":0.61} (many times a second)
    C->>G: closes hand into a fist
    G->>K: {"type":"click"}
    K->>K: clicks "Add", the cart updates
    K->>A: POST /orders (item IDs and quantities only, plus the JWT)
    A->>D: read current prices, check outlets are approved and open
    A->>D: save the order with a random pickup code
    K->>A: POST /payments/demo-wallet
    A->>D: debit wallet and mark the order paid (one transaction)
    A-->>K: paid order, pickup code
    K-->>C: shows the QR code and pickup code
```

1. **See:** the webcam films the customer. OpenCV reads each frame.
2. **Track:** MediaPipe finds 21 points on the hand.
3. **Point:** `gesture_engine.py` maps the centre of the palm to a screen position and smooths it with the One Euro filter, so the cursor is steady but still quick.
4. **Send:** the websockets library sends the position to the browser.
5. **Click:** when all four fingers fold for two frames, the server sends a click. `HandCursor` presses the highlighted button.
6. **Cart:** `CartContext` adds the dish. Dishes from several outlets can share one cart.
7. **Order:** at checkout the kiosk sends **only item IDs and quantities**. It never sends prices.
8. **Price:** the API recalculates the bill from the database: subtotal, promo discount, 5% tax and a ₹2 platform fee.
9. **Pay:** the wallet is debited in one database transaction that can never go below zero, even if two payments arrive at the same moment.
10. **Collect:** the customer gets a 6-digit pickup code and QR code.

### 4.2 The vendor prepares the order

1. The vendor panel checks for new orders every 8 seconds.
2. The vendor clicks **Start preparing**, then **Mark ready**. Every change is checked against the order state machine:

```
PLACED ──pay──▶ CONFIRMED ──▶ PREPARING ──▶ READY ──pickup scan──▶ COMPLETED
   └──────────────┴──▶ CANCELLED (customer, before preparation starts; wallet refunded)
```

3. The customer shows the QR code or reads out the code. The API compares it in constant time and marks the order **COMPLETED**.

### 4.3 A new outlet joins

```
Vendor signs up ──▶ outlet created as PENDING and closed (hidden from customers)
                    vendor signs in and builds the menu
                           │
                           ▼
      admin clicks Approve ──▶ ACTIVE ──▶ vendor clicks "Open for orders" ──▶ visible on the kiosk
      admin clicks Reject / Suspend ──▶ SUSPENDED (hidden and closed)
```

So nobody can put a fake outlet in front of customers without an admin's approval.

### 4.4 Money between FlameFlick and outlets (calculated, not paid out)

Every night at 01:00, for each outlet:

- **commission** = the outlet's sales × its commission rate (10% by default);
- **payout** = sales − commission.

When one order includes several outlets, the promo discount is shared between them in proportion to what each sold. These figures are stored as **settlements** for the admin to see. **No money is actually transferred**; see section 6.

### 4.5 How a code change reaches the live site

```
Developer pushes to GitHub (main)
        │
        ▼
GitHub Actions: type checks · tests · test database · builds · Docker images
        │ all green?
        ├── no  ──▶ nothing is deployed
        └── yes ──▶ Render rebuilds the API (applies new migrations on start)
Vercel rebuilds the kiosk website from the same push
```

---

## 5. Security in one table

| Threat | How FlameFlick stops it |
| --- | --- |
| Someone signs up as an admin | Sign-up has no role field; unknown fields are rejected |
| Browser changes a price | The API ignores client prices and recalculates from the database |
| Password guessing | Rate limiting (10 sign-in attempts per account per 5 minutes) |
| Stolen database | Passwords are bcrypt hashes, never stored or returned in plain text |
| Fake outlet | New outlets are hidden until an admin approves them |
| Spending credits twice | Wallet debit is one conditional SQL update inside a transaction |
| Forged payment confirmation | Razorpay signatures checked with HMAC-SHA256 on the server |
| Guessing pickup codes | Cryptographically random codes, compared in constant time |
| Camera privacy | Video never leaves the kiosk PC; the gesture server only listens on `127.0.0.1` |
| Secrets in the website | Only harmless `NEXT_PUBLIC_*` settings reach the browser; keys stay on the API server |
| Public demo password on the live site | The live database was set up with a new random password |

---

## 6. Why real money is not integrated yet

### What exists today

- **FlameFlick Wallet:** every customer gets **500 simulated credits** and can add up to 1,000 more at a time from the Wallet page, for free. The credits **have no monetary value**. They let the whole flow (order, pay, refund, pickup, payouts) be demonstrated end to end.
- **Razorpay code is already written but switched off.** The API can create a Razorpay order, open Razorpay's checkout window and verify the payment signature securely. It only turns on when `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` are set on the server. On the live site they are not set, and `/api/health` reports `"razorpay": false`.

So the gap is not "no payment code". It's that taking real money responsibly needs things a student or pilot project doesn't have yet.

### The reasons

**1. A payment gateway needs a verified business.**
Accepting real payments with Razorpay (or any Indian gateway) requires **live keys**. Razorpay issues those only after KYC of a registered business: PAN, a business bank account, and business and website details. FlameFlick has no legal entity or business bank account yet, so only test keys could be used, and those move no real money.

**2. Money would be collected on behalf of other businesses.**
FlameFlick is a **marketplace**: one payment can cover dishes from several outlets. Paying the outlets their share correctly needs a split-payment product such as **Razorpay Route**. That means KYC for every outlet, their bank accounts, and settlement rules. Today the nightly settlement job **only calculates** commission and payouts; it does not transfer money.

**3. A real wallet is a regulated product.**
Storing customers' money in a wallet that can be spent at several separate shops is, in India, a **prepaid payment instrument (PPI)** under the Payment and Settlement Systems Act, 2007. Issuing one generally needs **RBI authorisation**, which is far beyond a project like this. That's why the FlameFlick Wallet is deliberately **simulated** and clearly labelled as having no value. A real version would either use a licensed partner's wallet or charge customers directly per order, with no stored balance.

**4. Missing safety pieces for real money.**
These need to be built before real customers pay:

- **No payment webhook.** Payment is confirmed by the kiosk's browser calling the API. If the kiosk loses its connection right after the customer pays, the money is taken but the order stays unpaid. A **Razorpay webhook** (Razorpay calling the API directly) is needed to reconcile such cases.
- **Refunds are manual.** Cancelling a card or UPI order is refused by the API; staff would refund it from the Razorpay dashboard. Real use needs automatic refunds through the Razorpay API.
- **No email verification or password reset.** Anyone can sign up with any email address. That's acceptable for credits but not for real money, receipts or disputes.
- **Disputes and chargebacks.** A customer can dispute a card payment. Someone has to answer within the bank's deadlines, with order records as evidence.

**5. Tax and paperwork.**
Real sales need proper **GST invoices** per outlet, records kept for audits, and clear terms of service, refund policy and privacy policy published on the site. The current prices include an illustrative 5% tax line, not a legal invoice.

**6. It has not been tested with real payment flows.**
The Razorpay integration has unit tests for its signature check, but it has never been run end to end even with Razorpay's **test keys**. Honest testing comes first: a full purchase, a failed payment, a refund and a dropped connection, all in test mode.

### What it would take (in order)

1. Run the full Razorpay flow with **test keys** and fix what it reveals.
2. Add the **webhook** (`payment.captured`, `payment.failed`) with signature checking, and automatic **refunds**.
3. Add **email verification**, **password reset**, and receipts by email.
4. Register the business, complete **Razorpay KYC**, and publish the terms, refund and privacy policies.
5. Decide how outlets are paid: **Razorpay Route** with outlet KYC, or the venue collecting centrally and paying outlets itself.
6. Replace the stored wallet with **direct per-order payment** (cards, UPI), unless a licensed wallet partner is used.
7. Switch to **live keys** only after a supervised pilot.

**In short:** real money is not integrated because doing it properly needs:

- a registered business;
- payouts that are legal and correct for several separate outlets;
- an approach to stored balances that fits RBI's rules;
- reliability features (webhooks, automatic refunds, verified accounts) that are still to be built.

The payment code is ready to be switched on. These prerequisites aren't in place yet. Until they are, the simulated wallet demonstrates the complete flow safely, with **zero financial risk** to customers or outlets.

---

## 7. Quick answers for questions

**Why gestures instead of touch?**
Shared touchscreens collect germs and fingerprints. A hand in the air is hygienic, and it also helps people who find a touchscreen awkward to reach. Touch still works as normal.

**Does the kiosk record video?**
No. Frames are processed in memory on the kiosk PC and thrown away. Only cursor positions and clicks leave the gesture server, and only to the browser on the same PC.

**What if the internet goes down?**
The kiosk switches to offline demo mode with the bundled menu. Live orders need the API, so they pause until the connection returns.

**Why is the first load sometimes slow?**
The API is on Render's free plan, which sleeps after 15 minutes without requests and takes about a minute to wake up. A paid plan removes this.

**Why PostgreSQL rather than MongoDB?**
Orders, payments and wallets need **transactions**: several changes that succeed or fail together. They also need strict relations, such as an order item always belonging to an order and a menu item. A relational database does both naturally.

**Why NestJS rather than plain Express?**
NestJS gives a clear structure (modules, controllers, services, guards, validation) that keeps a growing API organised and testable. Express still runs underneath it.

**Can it run at another venue?**
Yes. Nothing is tied to one institution:

- outlets sign up themselves, and an admin approves them;
- the menu comes from the database;
- the colours, currency symbol, fee and tax rate are settings.
