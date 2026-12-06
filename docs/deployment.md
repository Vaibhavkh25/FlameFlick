# Deploying FlameFlick

This puts FlameFlick on the internet with free plans:

| Part | Host | Address you get |
| --- | --- | --- |
| Database | Neon, a separate branch named **live** | (private connection string) |
| API | Render, from `render.yaml` | `https://flameflick-api.onrender.com` (or similar) |
| Kiosk website | Vercel | `https://flameflick.vercel.app` (or similar) |
| Gesture server | Stays on each kiosk PC | `ws://127.0.0.1:8765` |

It takes about 30 minutes. You need the GitHub repository and the Neon account used for development.

Free plans have limits worth knowing:

- **Render** stops a free API after 15 minutes with no requests. The next request wakes it in about a minute, so the first page load of the day is slow.
- **Neon** suspends an idle database after a few minutes and wakes it in about a second.

For a pilot that has to be fast all day, move the API to a paid instance.

## 1. Production database

Development and production must not share a database: the development seed wipes everything.

1. In the Neon console, open your project → **Branches** → **Create branch**:
   - **Name:** `live`. Newer Neon projects already call their default branch `production` (or `main`), and that's the one development uses.
   - **Auto-delete:** **Never**. Any other choice deletes the live database.
   - **Parent branch:** the default branch, with **Branch data and schema**.
2. Open the new `live` branch, click **Connect**, check that the branch selector says `live`, show the password and copy the connection string.
3. From the FlameFlick folder, run the script **with `-Reseed`**, because the new branch is a copy of development, demo accounts included:

   ```powershell
   powershell -ExecutionPolicy Bypass -File platform\scripts\setup_production_db.ps1 -Reseed
   ```

   Paste the connection string when asked, then type `WIPE` to confirm.

The script:

- refuses to continue if the string points at the database in your `platform/backend/.env`;
- creates the tables;
- loads the sample vendors and menu. The admin, vendor and customer accounts get **one new random password**, which is shown once. Save it in a password manager;
- leaves the production connection string **on your clipboard** for the next step. It doesn't write it to any file.

`-Reseed` wipes the copied development data, including the demo accounts with the public password, and loads fresh sample data with the new password. If you run the script without `-Reseed` on a database that has accounts, it keeps the data and warns in red about any account still using `flameflick-demo`.

## 2. API on Render

1. Sign in at https://render.com with GitHub, and allow it to read the `FlameFlick` repository.
2. Click **New → Blueprint** and pick the repository. Render reads `render.yaml` and proposes the `flameflick-api` web service.
3. Fill in the values it asks for:
   - `DATABASE_URL`: paste the production connection string from step 1.
   - `CORS_ORIGINS`: put `https://example.invalid` for now. You'll replace it once the kiosk has an address.
4. Click **Apply**. The first build takes 5–10 minutes. Render generates `JWT_SECRET` itself, and the container creates any missing tables on start.
5. When the service shows **Live**, open `https://<your-service>.onrender.com/api/health`. It should report `"status":"ok"` with the database connected.

## 3. Kiosk on Vercel

1. Sign in at https://vercel.com with GitHub. Click **Add New → Project** and import `FlameFlick`.
2. Set **Root Directory** to `platform/frontend`. Vercel detects Next.js.
3. Under **Environment Variables**, add:

   | Name | Value |
   | --- | --- |
   | `NEXT_PUBLIC_API_URL` | `https://<your-service>.onrender.com` (no `/api`, no trailing slash) |
   | `NEXT_PUBLIC_GESTURE_WS_URL` | `ws://127.0.0.1:8765` |
   | `NEXT_PUBLIC_CAMERA_URL` | `http://127.0.0.1:8766` |
   | `NEXT_PUBLIC_CURRENCY_SYMBOL` | `₹` |
   | `NEXT_PUBLIC_PLATFORM_FEE` | `2` |
   | `NEXT_PUBLIC_TAX_PERCENT` | `5` |

4. Click **Deploy**. Note the address, for example `https://flameflick.vercel.app`.

`NEXT_PUBLIC_*` values are built into the website and anyone can read them, so never put a secret in one.

## 4. Connect the two

1. On Render, open `flameflick-api` → **Environment**.
2. Set `CORS_ORIGINS` to the Vercel address, for example `https://flameflick.vercel.app`. Separate several addresses with commas.
3. Save. Render restarts the API.

## 5. Check it

Open the Vercel address and check:

- [ ] The badge shows **Live** after signing in, not **Demo mode**.
- [ ] A new customer account can be created at `/register` and can place an order with wallet credits.
- [ ] `admin@flameflick.test`, with the password from step 1, can open `/admin`.
- [ ] `flameflick-demo` does **not** work on the live site.
- [ ] Eleven wrong passwords for one account within five minutes give "Too many attempts".
- [ ] A vendor sign-up appears on the admin dashboard and can be approved.

Then change the three seeded accounts' passwords (Profile → Change password), or stop using the ones you don't need.

## Kiosk PCs

Each kiosk runs the gesture server locally, as in [setup-guide.md, section C](setup-guide.md#c-setting-up-a-kiosk-at-your-venue). Open the Vercel address full-screen in Chrome. Recent versions of Chrome ask once whether the site may connect to devices on the local network; allow it, or gestures won't connect. This was tried on one Windows laptop in Chrome against the deployed site, and gestures worked.

## Updating

Every push to `main` redeploys both automatically:

- **Kiosk:** Vercel rebuilds it when the GitHub account that owns the repository imported it.
- **API:** the last CI job, *Deploy API to Render*, calls Render's deploy hook once every check has passed, so a broken commit is never deployed. To set it up once:
  1. On Render, open `flameflick-api` → **Settings** → **Deploy Hook** and copy the URL.
  2. On GitHub, signed in as the repository owner, open the repository → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**.
  3. Name it `RENDER_DEPLOY_HOOK_URL` and paste the URL as the value.

  Treat the hook URL like a password: anyone who has it can start deploys. Until the secret exists, the job skips itself. New migrations run when the API container starts. Run CI before pushing; it already checks migrations against a fresh database.

## Known limits of this setup

- Rate limits are kept in the API's memory. They reset when Render restarts the service, and they aren't shared between several instances. That's fine for one free instance.
- `TRUST_PROXY=1` assumes one proxy between visitors and the API. If the "Too many attempts" message appears for many different people at once, Render is passing a proxy address; raise the value and redeploy.
- Images are still URLs; there is no upload yet.
- Razorpay is off until you add `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` (test keys first) under Environment on Render.
