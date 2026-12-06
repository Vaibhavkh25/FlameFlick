# FlameFlick setup guide

Step-by-step instructions for three situations:

- [A. Quick UI demo (no database, no camera)](#a-quick-ui-demo)
- [B. Full local stack](#b-full-local-stack)
- [C. Setting up a kiosk at your venue](#c-setting-up-a-kiosk-at-your-venue)

Commands are written for a POSIX shell (macOS, Linux, Git Bash on Windows). PowerShell equivalents are given where they differ.

---

## A. Quick UI demo

Only Node.js 20+ is needed.

```bash
cd platform/frontend
npm install
npm run dev
```

Open http://localhost:3000. With no `NEXT_PUBLIC_API_URL` the kiosk runs in **offline demo mode**: the sample menu is bundled, you start with 500 simulated credits, and orders are stored in this browser.

To try gestures without a camera, open Profile, set **Gesture style** to *Finger counts*, click **Use gestures**, then press **Alt+1 … Alt+5** and **Alt+0**.

---

## B. Full local stack

### 1. Database

Pick one of the three options below.

#### Free hosted PostgreSQL (Neon)

Nothing to install, no local password, and teammates can share the same data. It needs an internet connection while the API runs.

1. Sign up at https://neon.tech (the free plan is enough) and create a project. Name it `flameflick` and choose the region closest to you.
2. On the project dashboard, click **Connect**. Leave the database as `neondb`, show the password, and copy the connection string. It starts with `postgresql://`. The pooled or direct version both work; the script switches to the direct address that migrations need.
3. From the FlameFlick folder, run:

   ```powershell
   powershell -ExecutionPolicy Bypass -File platform\scripts\setup_cloud_db.ps1
   ```

   Paste the connection string when asked (it isn't shown on screen) and press Enter.

The script:

- adds `sslmode=require` and a 30-second connect timeout, because a free database sleeps when idle;
- drops `channel_binding`, which Prisma doesn't understand;
- writes `platform/backend/.env` (with a random `JWT_SECRET` the first time) and `platform/frontend/.env.local`;
- checks the connection, and puts your previous `.env` back if it fails;
- creates the tables, and loads the sample vendors and demo accounts **only if the database has no users yet**.

Add `-Reseed` to wipe and reload the sample data. On a shared database this wipes it for everyone, so agree on it first.

**Cannot reach the database (`P1001`).** Some home routers, phone hotspots and internet providers refuse to look up database addresses such as `ep-....neon.tech`, while public DNS finds them; the script says so when it detects this. Switch the PC to public DNS in an Administrator PowerShell (use your adapter's name from `Get-NetAdapter`, for example `Wi-Fi`):

```powershell
Set-DnsClientServerAddress -InterfaceAlias "Wi-Fi" -ServerAddresses 1.1.1.1,8.8.8.8
Clear-DnsClientCache
```

To go back to the network's own DNS: `Set-DnsClientServerAddress -InterfaceAlias "Wi-Fi" -ResetServerAddresses`. A school or office network that blocks port 5432 needs a different network.

Other providers work the same way. For Supabase, use the **Session pooler** string; the script changes the transaction pooler's port 6543 to 5432.

**Sharing with a teammate:** send them the connection string privately (not in the repository, a chat group or an issue) and have them run the same script. Each person keeps their own `JWT_SECRET`, so a sign-in on one PC doesn't carry over to another; accounts and orders are shared. Anyone who has the connection string can read and change all the data. If it leaks, reset the password in Neon (**Roles → Reset password**) and run the script again.

Then start everything with `powershell -ExecutionPolicy Bypass -File platform\scripts\start_local.ps1` (add `-NoCamera` to skip the gesture server).

#### Windows: use the PostgreSQL you already have

If PostgreSQL is installed on your PC (for example version 17 as a Windows service), one script does steps 1 and 2 for you. From the FlameFlick folder:

```powershell
powershell -ExecutionPolicy Bypass -File platform\scripts\setup_local_db.ps1
```

It will:

1. Ask for the password of your `postgres` user (the one chosen when PostgreSQL was installed). It is used only while the script runs and is not saved anywhere.
2. Create a login role `flameflick` with a random password, and a database `flameflick` owned by it. Your other databases are not touched.
3. Store FlameFlick's tables in a tablespace folder on another drive (default `D:\FlameFlickData\postgres`), so they don't use space on the drive where PostgreSQL is installed.
4. Write `platform/backend/.env` (database URL and a random `JWT_SECRET`) and `platform/frontend/.env.local`.
5. Create the tables and load the sample vendors and demo accounts.

Running it again is safe: it keeps your data, resets the `flameflick` role's password and updates `.env`. Options: `-PgBin` (folder with `psql.exe`, default `C:\Program Files\PostgreSQL\17\bin`), `-Port` (default 5432), `-DataDir` (an empty folder for the tablespace), `-Reseed` (wipe and reload the sample data).

Then start everything, each part in its own window:

```powershell
powershell -ExecutionPolicy Bypass -File platform\scripts\start_local.ps1
```

Add `-NoCamera` to skip the gesture server. Open http://localhost:3000 after about 20 seconds. Close a window to stop that part.

**Forgotten postgres password.** If the script says it could not sign in, the password is wrong. Try the one you use for pgAdmin first. To set a new one (needs an Administrator PowerShell):

1. Open `C:\Program Files\PostgreSQL\17\data\pg_hba.conf` in Notepad as Administrator.
2. On the lines for `127.0.0.1/32` and `::1/128`, change the last word (`scram-sha-256`) to `trust`, and save.
3. Restart the service: `Restart-Service postgresql-x64-17`.
4. Set a new password: `& 'C:\Program Files\PostgreSQL\17\bin\psql.exe' -h localhost -U postgres -c "ALTER USER postgres PASSWORD 'your-new-password';"`
5. Change those two lines back to `scram-sha-256`, save, and restart the service again. Leaving `trust` in place lets anyone on the PC into every database.

To remove FlameFlick's database later, run in `psql` as `postgres`: `DROP DATABASE flameflick; DROP TABLESPACE flameflick_ts; DROP ROLE flameflick;`, then delete the tablespace folder.

#### Using Docker

```bash
cd platform/infra
docker compose up -d postgres
```

This starts PostgreSQL 16 on `localhost:5433` (not 5432, so it can run next to a PostgreSQL you already have) with user `flameflick`, password `flameflick_dev` and database `flameflick`. These are local development values only.

Without Docker, install PostgreSQL 14+ and create a user and database, then use their URL in the next step.

### 2. API

```bash
cd platform/backend
cp .env.example .env          # PowerShell: Copy-Item .env.example .env
npm install
npx prisma migrate deploy
npx prisma db seed
npm run start:dev
```

Edit `.env` first if your database URL differs. Check http://localhost:3001/api/health.

The seed creates three accounts. Their password is the value of `SEED_DEMO_PASSWORD` in `.env` (default `flameflick-demo`):

| Email | Role | Can open |
| --- | --- | --- |
| `customer@flameflick.test` | Customer | Kiosk, orders, wallet |
| `vendor@flameflick.test` | Vendor (Campus Café) | `/vendor-panel` |
| `admin@flameflick.test` | Admin | `/admin`, `/vendor-panel` for any outlet |

Each starts with 500 simulated credits. The seed **wipes existing data** every time it runs.

### 3. Kiosk

```bash
cd platform/frontend
cp .env.example .env.local    # NEXT_PUBLIC_API_URL=http://localhost:3001
npm install
npm run dev
```

Sign in at http://localhost:3000/login, or create an account at http://localhost:3000/register. The badge next to the logo changes from **Demo mode** to **Live** once you are signed in and the API is reachable.

**Trying the vendor sign-up flow:**

1. At `/register`, choose **Vendor**, fill in your details and the outlet name, and create the account. You land in the vendor panel with the outlet marked *pending*.
2. Open the **Menu** tab and add a few dishes.
3. Sign out (Profile → Sign out), sign in as `admin@flameflick.test`, and click **Approve** next to the outlet on the admin dashboard.
4. Sign back in as the vendor and click **Open for orders**. The outlet now appears on the kiosk home screen.

### 4. Gesture server

Python 3.10–3.13 is required (MediaPipe has no wheels for newer versions).

```bash
cd cv-backend
python -m venv .venv
source .venv/bin/activate     # PowerShell: .venv\Scripts\Activate.ps1
pip install -r requirements.txt
python download_model.py      # downloads models/hand_landmarker.task (about 8 MB)
python cv_server.py
```

Check http://127.0.0.1:8766/health: `"camera": true` means frames are coming in. Open http://127.0.0.1:8766/stream to see the annotated preview.

In the kiosk, click **Use gestures**. The camera dock shows the preview and lights one flame pip per finger it sees.

No camera? Run `python cv_server.py --simulate` and type a number from 0 to 5, then Enter, to send that gesture.

### 5. Everything in Docker (optional)

```bash
cd platform/infra
docker compose up -d --build
docker compose exec backend npx prisma db seed
```

This runs PostgreSQL, the API (migrations applied on start) and a production build of the kiosk. The gesture server still runs on the host, because it needs the camera.

### 6. Optional: Razorpay test payments

1. Create a Razorpay account and generate **test mode** keys.
2. Put them in `platform/backend/.env`:
   ```
   RAZORPAY_KEY_ID="rzp_test_..."
   RAZORPAY_KEY_SECRET="..."
   ```
3. Restart the API. `GET /api/payments/config` now reports `razorpay.enabled: true`, and signed-in users see a card/UPI option at checkout.

The key secret is only read by the API; never put it in a `NEXT_PUBLIC_*` variable.

---

## C. Setting up a kiosk at your venue

### Hardware

- A PC or mini PC (a recent Intel i3 / Ryzen 3 or better handles hand tracking at 20–30 fps).
- A touchscreen or regular display, mounted at a comfortable height.
- A USB webcam (720p is plenty) above the screen, angled to frame one person's upper body. Avoid pointing it at a walkway, so passers-by don't trigger gestures.
- Even lighting on the customer's hands; avoid strong backlight.

### Software

1. Install Python 3.10–3.13 and the gesture server as in [B.4](#4-gesture-server). Keep the default host `127.0.0.1`.
2. Start it automatically at login:
   - **Windows:** Task Scheduler → *Create Task* → trigger *At log on* → action `C:\path\to\cv-backend\.venv\Scripts\python.exe` with arguments `cv_server.py` and *Start in* `C:\path\to\cv-backend`.
   - **Linux:** a systemd user service with `ExecStart=/path/to/cv-backend/.venv/bin/python cv_server.py` and `WorkingDirectory=/path/to/cv-backend`, enabled with `systemctl --user enable --now`.
   - **macOS:** a LaunchAgent plist with the same command. Grant the Python binary camera access in *System Settings → Privacy & Security → Camera*.
3. Open the hosted kiosk URL full-screen in a Chromium-based browser, for example `chrome --kiosk https://kiosk.example.com`. Chromium allows an HTTPS page to reach the gesture server on `127.0.0.1`.
4. Turn gestures on once (the setting is remembered in the browser).

### Your own vendors and menu

The sample catalogue lives in `platform/backend/prisma/catalog.json`. For a quick pilot:

1. Edit the vendors, categories and items in that file (keep `id` values unique; items reference vendors by `vendorId`).
2. Run `bash platform/scripts/sync_catalog.sh` to copy it into the kiosk's offline fallback.
3. Re-run `npx prisma db seed` (this wipes existing data).

For production, manage vendors and menu items through the API (`POST /api/menu`, `PATCH /api/menu/:id`, `PATCH /api/vendors/:id` for opening and closing an outlet) or directly in the database, and create real vendor and admin accounts instead of the seeded ones.

### Checklist before going live

For free hosting on Neon, Render and Vercel, follow [deployment.md](deployment.md); it covers most of these points.


- [ ] Strong `JWT_SECRET` (32+ random characters) and `NODE_ENV=production` on the API.
- [ ] `CORS_ORIGINS` lists only your kiosk and staff URLs.
- [ ] Seeded demo accounts removed or their passwords changed.
- [ ] Someone is responsible for reviewing new vendor sign-ups on the admin dashboard.
- [ ] Razorpay in test mode until a full purchase and refund have been checked.
- [ ] Gesture server starts after a reboot, and `/health` shows `"camera": true`.
- [ ] Staff know how to sign out a session left on the kiosk (Profile → Sign out).
