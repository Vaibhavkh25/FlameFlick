# FlameFlick: handoff prompt

Paste everything below the line into your AI coding assistant, with the FlameFlick folder open as the working directory. It explains the project, what is finished and verified, what is left, and the rules to follow.

---

You are continuing work on **FlameFlick**, a touchless food-ordering kiosk for shared venues such as campuses, office parks and hospitals. Customers browse several vendors, build one cart, pay and collect their food with a pickup code. They can use the touchscreen, or their hand in front of a webcam: a cursor follows the palm and making a fist clicks. Vendors sign up, wait for admin approval, then manage their menu and orders. Admins approve vendors and run payouts.

Before changing anything, read these files in order:

1. `README.md`: features, commands, API endpoints, known limitations.
2. `docs/technology-guide.md`: every technology, its role, the life of one order, the key algorithms.
3. `docs/architecture.md`: design decisions, the order state machine and outlet approval.
4. `docs/setup-guide.md`: how to run everything.

## Project layout

| Folder | What it is | Stack |
| --- | --- | --- |
| `platform/frontend` | Kiosk web app (customer, vendor and admin screens) | Next.js 14 pages router, React 18, TypeScript, CSS design system in `styles/globals.css` (+ Tailwind utilities) |
| `platform/backend` | REST API under `/api` | NestJS 10, Prisma 5, PostgreSQL, JWT (Passport), bcryptjs, class-validator |
| `cv-backend` | Gesture server on the kiosk PC | Python 3.10–3.13, OpenCV, MediaPipe HandLandmarker, websockets (port 8765), MJPEG/health HTTP (port 8766) |
| `platform/mobile` | Flutter companion app | Prototype only; screens use sample data |
| `platform/infra` | Dockerfiles and `docker-compose.yml` (database on host port 5433) | Docker |
| `platform/scripts` | `setup_cloud_db.ps1`, `setup_production_db.ps1`, `setup_local_db.ps1`, `start_local.ps1` (Windows), `run_local.sh`, `sync_catalog.sh` | PowerShell, bash |
| `.github/workflows/ci.yml` | Type checks, tests, build, migrations and seed, Docker builds | GitHub Actions |

## What is done and verified

- **Kiosk:**
  - vendor browsing, search and filters;
  - multi-vendor cart, promo codes (`FLAME10`, `WELCOME25`), checkout;
  - simulated wallet and optional Razorpay;
  - pickup QR, order tracking and cancellation;
  - nutrition page;
  - dark and light themes;
  - offline demo mode when the API is unreachable.
- **Accounts:**
  - customer sign-up;
  - vendor sign-up, which creates a PENDING, closed outlet that is hidden from customers;
  - admin approve, reject, suspend and reactivate;
  - profile edit and password change;
  - sign-in redirect by role.
- **Vendor panel:** Orders, Menu (add, edit, hide and show dishes) and Outlet settings tabs.
- **Gestures:**
  - hand cursor (palm position, One Euro smoothing, fist click, edge scroll), which is the default;
  - finger-count mode as an option;
  - tested live on one laptop webcam.
- **Tests that pass:**
  - API: 37 Jest tests and `tsc`;
  - kiosk: 26 Jest tests, `tsc`, `next lint`, `next build` (15 pages);
  - gesture engine: 26 Python unittests.
- **End-to-end check:** the sign-up, approval and visibility flow was checked against a real PostgreSQL and API (23 checks), and in the browser.
- **Windows database setup:** `setup_local_db.ps1` was tested against a test PostgreSQL server: first run, second run and API start-up.

## Not done or not verified

Do not claim any of these work until you have checked them:

- **Deployed as a pilot:** kiosk https://flame-flick.vercel.app (Vercel, auto-deploys from `main`), API https://flameflick-api.onrender.com (Render free plan, redeployed by the last CI job once `RENDER_DEPLOY_HOOK_URL` is set), database on the Neon `live` branch. The seeded accounts there use a private password held by the owner. Gestures work against the hosted site (tried on one Windows laptop in Chrome, gesture server running locally). It is on GitHub (`Vaibhavkh25/FlameFlick`, branch `main`) and CI has passed there, so item 1 below is done; the repository is public, not private.
- `setup_local_db.ps1` has not been run against the owner's own PostgreSQL 17 (it needs their `postgres` password).
- `setup_cloud_db.ps1` has been run successfully against the owner's Neon database (migrations applied, sample data loaded). It has not been tried with Supabase.
- Razorpay was never tested with real test-mode keys.
- The Flutter app has never been built.
- Gestures were tested with one webcam, one person, in daylight only.

## Getting started on your machine

1. Install Node.js 20+, Python 3.10–3.13 and PostgreSQL 14+ (or Docker).
2. Database and API:
   - **Shared hosted database (Neon):** ask the project owner for the connection string, then run `powershell -ExecutionPolicy Bypass -File platform\scripts\setup_cloud_db.ps1` and paste it. Don't use `-Reseed` on the shared database without agreeing it first.
   - **Windows, own PostgreSQL:** `powershell -ExecutionPolicy Bypass -File platform\scripts\setup_local_db.ps1`.
   - Then start everything with `platform\scripts\start_local.ps1`.
   - **Other systems:** follow `docs/setup-guide.md` section B.
3. Gesture server:
   - `cd cv-backend`
   - `python -m venv .venv`
   - activate the venv
   - `pip install -r requirements.txt`
   - `python download_model.py`
   - `python cv_server.py` (or `--simulate` if there is no camera)
4. Demo accounts after seeding (password `flameflick-demo`): `customer@flameflick.test`, `vendor@flameflick.test`, `admin@flameflick.test`.
5. Run every check before you start, so you know the baseline is green:
   ```
   cd platform/backend  && npm test && npm run typecheck
   cd platform/frontend && npm test && npm run lint && npm run typecheck && npm run build
   cd cv-backend        && python -m unittest discover -s tests
   ```

## Remaining work, in priority order

Do one item at a time. For each: make the change, add tests, run all checks, update the README and docs, then report what you verified.

1. **Put the project under version control.**
   - `git init` and a first commit.
   - Confirm `.gitignore` excludes `node_modules`, `.next`, `dist`, `.venv`, `.env`, `.env.local` and `cv-backend/models/*.task`.
   - Push to a private GitHub repository and confirm the CI workflow passes there.
2. **Idle sign-out on the shared kiosk.** After about 90 seconds without touch or gesture activity, show a "Still there?" dialog. Sign out and clear the cart if there is no answer. The dialog must be usable with the hand cursor.
3. **Rate limiting on auth routes.** Done: `@nestjs/throttler` on `/auth/login`, `/auth/register`, `/auth/register/vendor` and `/users/me/password` (`src/common/rate-limit.ts`). Move the counters to Redis if the API ever runs as several instances.
4. **Password reset and email verification.** Add a token table, expiry and an email provider abstraction, with a console logger in development. Vendor approval should also require a verified email.
5. **Razorpay webhook** (`payment.captured`, `payment.failed`) with signature verification. Use it to reconcile orders that the browser didn't confirm. Then test end to end with Razorpay **test** keys.
6. **Image upload** for menu items and outlet covers. Images are URL-only today. Add size and type checks; storage can be local disk in development and S3-compatible in production.
7. **Live order updates.** Replace polling (vendor panel every 8 s, orders every 10 s) with server-sent events or WebSockets.
8. **Admin tools.**
   - Create or deactivate staff accounts.
   - Edit an outlet's commission percentage.
   - Search the account list.
9. **Gesture robustness.**
   - When several hands are visible, follow the one nearest the screen.
   - Test in other lighting conditions and with other webcams.
   - Document the tuning options (`--pointer-region`, `--click-frames`, `--hysteresis`).
10. **Flutter app.** Wire the screens to the API (`lib/services/api_service.dart` already matches the endpoints), build it, and test sign-in, ordering and order status.
11. **Deployment.** Done as a pilot (see above and `docs/deployment.md`). Gestures against the hosted site were tried on one laptop. Remaining: try other kiosk PCs and webcams, and consider a paid Render instance so the API doesn't sleep.
    - Render generates `JWT_SECRET`; set `CORS_ORIGINS` to the Vercel address.
    - `setup_production_db.ps1` gives the seeded accounts a new random password; never seed production with the default.
    - Run through the go-live checklist in `docs/setup-guide.md`.
    - Report the deployment only after you have opened the live URLs and checked `/api/health`.

## Rules

- **Never commit secrets.** That includes `.env` files, API keys and passwords. Secrets live only on the API server; anything `NEXT_PUBLIC_*` is visible in the browser.
- **The API is the authority.** Never trust prices, roles or ownership sent by the browser. Validate every request with a DTO (`whitelist` and `forbidNonWhitelisted` are on globally). Check roles with `@Roles` and check outlet ownership.
- **Schema changes:**
  - edit `prisma/schema.prisma`;
  - run `npx prisma migrate dev --name <change>`;
  - commit the migration;
  - update the seed if needed;
  - if you change `prisma/catalog.json`, run `platform/scripts/sync_catalog.sh` (CI checks they match).
- **Keep the UI gesture-friendly:**
  - large targets (44 px or more);
  - put `data-gesture-ignore` on text inputs and selects;
  - give every interactive element a real `button` or `a` element;
  - put dialogs in `components/Modal.tsx`, so the cursor is limited to the dialog.
- **Use the design tokens** in `styles/globals.css` (`--char`, `--surface`, `--flame`, `--smoke`, `--leaf`, `--chili`) instead of new hard-coded colours. Check both dark and light themes.
- **Keep offline demo mode working** when the API is unreachable.
- **Be honest in reports.** Never claim a test passed unless you ran it, and never claim the app is deployed unless you opened the deployed URL. Say plainly what you could not check.
- **Keep the docs current.** Update `README.md`, `docs/technology-guide.md` and `docs/architecture.md` whenever behaviour, endpoints or technologies change. Remove items from "Known limitations" only when they are really solved.
- **Do not mention the name of any AI assistant** in the code, commits or documentation.
- **FlameFlick is an independent product.** Don't add references to the earlier university-specific project it started from, and don't modify that original project.

Start by reading the docs above and running all checks. Then propose a short plan for item 1 and wait for my approval before making changes.
