# NETFLEX 🎬 - Ultra-Smooth Streaming Experience

<p align="center">
  <strong>English</strong> | <a href="./README.zh-CN.md">简体中文</a>
</p>

> A high-performance, responsive streaming platform built following Netflix's signature UI/UX standards.
> Features multi-line high-speed streaming, automatic failover, personal accounts with isolated watchlists and watch history, weekly anime calendar, and bilingual support (English default & Chinese toggle).

---

## ✨ Features

- 🔴 **Netflix-Grade Immersive Experience**
  - **Billboard Hero Banner**: Dynamic poster gradients, age rating badges, 4K Ultra HD labels, and one-click immersive playback.
  - **Top 10 Today**: Iconic Netflix hollow numbers and card hover zoom effects (`Scale 1.05x`).
  - **Responsive on All Devices**: Optimized for 4K displays, laptops, tablets, and mobile smartphones with a dedicated mobile bottom bar.
  - **Native `<dialog>` Detail Modal**: Overview, cast & crew, stream line switcher, and interactive episode grid.

- 👤 **Netflix-Style Authentication & Profiles**
  - **Sign In & Sign Up Modal**: Translucent dark card with Remember Me and ReCAPTCHA styling.
  - **"Who's watching?" Profile Switcher**: Multi-profile support (e.g. Primary, Friends, Kids Zone) with distinct avatars.
  - **Data Isolation**: Watchlist and playback progress are strictly isolated per user and profile.
  - **One-Click Guest Demo**: Test all features in 0 seconds with zero configuration.

- ⚡ **Cinema Video Player**
  - Powered by **HLS.js** with hardware acceleration, automatic `m3u8` playlist recovery, and Safari/iOS native streaming support.
  - **Skip Intro (+90s)** button, along with ±10s fast forward and rewind.
  - **Playback Speed Selector** (`0.5x` to `2.0x`), volume slider, picture-in-picture, and native fullscreen.
  - Auto-hides controls after 3 seconds of inactivity.
  - Full keyboard shortcuts support (Space, arrow keys, F, M, Esc).
  - Automatically records watch progress percentage and exact timestamps for continuous episode binge-watching.

- 🌐 **Bilingual (i18n) Support**
  - **Defaults to English**, with instant one-click switching to Chinese (`zh-CN`).
  - Accessible via the navbar globe selector, profile dropdown, sign-in modal, and footer.
  - Automatically persists user language preferences in `localStorage`.

- 🚀 **Zero-Config Netlify Deployment**
  - Built-in `netlify.toml` and `netlify/functions/api.js` serverless function with CORS bypassing and anti-hotlinking proxy.

---

## 🛠️ Tech Stack

- **Frontend**: React 19 + TypeScript + Vite 6
- **Styling**: Tailwind CSS + Lucide React
- **Video Engine**: HLS.js (with auto error recovery & resume)
- **Local Server**: Express + Vite API Middleware
- **Cloud Hosting**: Netlify Serverless Functions

---

## 🚀 Getting Started

### Local Development

```bash
# 1. Clone repository
git clone https://github.com/li000592/netflex.git
cd netflex

# 2. Install dependencies
npm install

# 3. Start development server
npm run dev
```

Open `http://localhost:3000/` in your browser. Both the frontend and API middleware will run seamlessly under a single process.

### Production Run

```bash
# Build production bundle
npm run build

# Start production server
npm start
```

### Deploy to Netlify

1. Go to the [Netlify Dashboard](https://app.netlify.com/) and click **"Add new site" -> "Import an existing project"**.
2. Connect your GitHub repository: `li000592/netflex`.
3. Netlify will auto-detect settings from `netlify.toml`:
   - **Build command**: `npm run build`
   - **Publish directory**: `dist`
   - **Functions directory**: `netlify/functions`
4. Click **"Deploy Netflex"**. Your global HTTPS streaming site will be live within 1 minute!

---

## ⌨️ Player Shortcuts

| Key | Action |
| :--- | :--- |
| **Space** | Play / Pause |
| **← / →** | Rewind 10s / Fast Forward 10s |
| **↑ / ↓** | Volume Up / Down (10%) |
| **F** | Toggle Fullscreen |
| **M** | Mute / Unmute |
| **Esc** | Exit Fullscreen / Close Player |

---

## Security setup before you deploy

The browser no longer reads `netflex_accounts` or writes watch data with the anon key. Sign-in returns a server session token. `/api/user/sync` ignores any user id in the request and uses the token. Passwords are stored with scrypt. Existing plaintext passwords are rewritten the next time that account signs in.

### Netlify environment variables

Set these in **Site configuration → Environment variables**. Do not prefix the service role or the session secret with `VITE_` (that would ship them to the browser).

| Name | Required | Purpose |
| :--- | :--- | :--- |
| `NETFLEX_SESSION_SECRET` | Yes, in production | Random string, at least 16 characters. Signs session tokens. Example: `openssl rand -hex 32`. |
| `SUPABASE_URL` | Only if you use Supabase Auth or have accounts that exist only in `netflex_accounts` | Project URL, `https://<ref>.supabase.co`. |
| `SUPABASE_ANON_KEY` | Same as above | Anon key. Used only so the server can call `/auth/v1/user` with the user's own token. |
| `SUPABASE_SERVICE_ROLE_KEY` | Same, for legacy password rows | Server-only. Lets login verify and re-hash accounts that were stored in `netflex_accounts`. |
| `GOOGLE_CLIENT_ID` | No | Must match the Google OAuth client the site uses. Defaults to the client id already in the app. |

`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_GOOGLE_CLIENT_ID` are still read by the browser for Supabase Auth and the Google button. They are public. Never put the service role there.

Local `npm run dev` writes a session secret into `.data/session_secret` when `NETFLEX_SESSION_SECRET` is unset. Netlify will refuse sign-in until the variable is set.

### Supabase SQL

1. Deploy this version first and set the env vars above if you have accounts that live only in Supabase.
2. In the Supabase SQL editor, run [`supabase/migrations/001_lock_down_rls.sql`](supabase/migrations/001_lock_down_rls.sql). New projects can run [`supabase_schema.sql`](supabase_schema.sql) instead.
3. Ask existing password users to sign in once so plaintext hashes are upgraded.
4. Optionally run [`supabase/migrations/002_scrub_legacy_passwords.sql`](supabase/migrations/002_scrub_legacy_passwords.sql) to replace any remaining plaintext `password_hash` values with `revoked`.

### What happens to existing accounts

- **Server / Netlify Blobs accounts** keep working. The next successful sign-in replaces the stored plaintext password with a scrypt hash. Until that sign-in, the old value is still in the blob store, but the anon key can no longer read it.
- **Accounts that exist only in `netflex_accounts`** can still sign in after step 2 if `SUPABASE_SERVICE_ROLE_KEY` is set. Without that key, those users need to register again. Running script 002 before they sign in removes the only copy of their password.
- **Browser sessions from before this change** have no server token. The app treats them as signed out. Watch data stored under their user id on that device is merged again after they sign in.
- **The old local password list** (`netflex_registered_users`) is deleted on load. The client does not keep password hashes. Offline username/password accounts are gone. The guest demo button still works and stays on this device only.
- **New passwords** must be at least 8 characters.
- **Google sign-in** is checked with Google before a session is issued. A decoded ID token in the browser is not treated as proof.
- **Supabase Auth** sessions are checked with your project's `/auth/v1/user`. New users created that way use `auth.uid()` as their id, which matches the RLS policies. Older `user_*` / `google_*` ids do not, and those rows are not readable with the anon key.

### Still not done

Moving every legacy account into `auth.users`, so library rows can be owned by `auth.uid()` end to end, is left for a follow-up. Sync for existing accounts goes through the app server (Netlify Blobs, strong consistency), not through browser queries. Deletion tombstones are kept for 90 days so a later device does not restore a removed title. One configured catalog host (`dytt`) is still `http`; the player can only reach it by source id, not by a URL the client chooses.

---

## 📜 License

MIT License
