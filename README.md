# 📸 iMoments

**Your own private, unlimited photo album — free, no server.**

Photos are stored in your own private Telegram channel, and the beautiful gallery runs on free Cloudflare.

[🇬🇧 Interactive setup guide](https://jacobism.loc.cc/imoments-guide/?lang=en) · [🇮🇷 راهنمای نصب تصویری](https://jacobism.loc.cc/imoments-guide/?lang=fa)

| Light | Dark |
| --- | --- |
| ![Light theme](screenshots/app-light.png) | ![Dark theme](screenshots/app-dark.png) |

| Setup | Fullscreen |
| --- | --- |
| ![Setup wizard](screenshots/setup-wizard.png) | ![Lightbox](screenshots/lightbox.png) |

## Install in 4 steps (about 5 minutes)

1. **Click the blue Deploy button** and sign in with free [Cloudflare](https://dash.cloudflare.com/sign-up) and [GitHub](https://github.com/signup) accounts.
2. **Create a Telegram bot:** message [@BotFather](https://t.me/BotFather), send `/newbot`, keep the token.
3. **Create a private channel:** make a private Telegram channel, add your bot as Admin, send a "hi" message.
4. **Set a password and you're done!** Open the site address Cloudflare gave you, enter the token, channel, and password.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/m0riii/imoments)

> ⚠️ **Important:** Do **not** use Cloudflare's "Import from Git" menu — click the blue Deploy button directly so Cloudflare doesn't select an old repo from your GitHub account.
> ⚠️ Finish step 4 right after Deploy; until you set a password, the setup page is open.

## Features

- 🖼️ Liquid-glass gallery, light & dark, Persian & English
- 📱 Installs on your phone like an app (PWA)
- 📁 Albums, favorites, search, tags, captions
- 📤 Drag & drop upload, original quality preserved
- 🍎 iPhone photos (HEIC) converted automatically
- 🔒 Password lock; the bot token never reaches the browser

## Good to know

- Each file max **20 MB** (Telegram limit); plenty for photos and screenshots.
- Photos live on Telegram's servers, but in your private channel, visible only with your password.
- Cloudflare is free; personal use costs nothing.

---

<div dir="rtl">

## 🇮🇷 فارسی

**آلبوم عکس خصوصی و نامحدود خودت — رایگان، بدون سرور.**

عکس‌ها توی کانال خصوصی تلگرام خودت ذخیره می‌شن و گالری قشنگش با Cloudflare رایگان بالا میاد.

[🇮🇷 راهنمای نصب تصویری](https://jacobism.loc.cc/imoments-guide/?lang=fa) · [🇬🇧 English guide](https://jacobism.loc.cc/imoments-guide/?lang=en)

| روشن | تیره |
| --- | --- |
| ![Light theme](screenshots/app-light.png) | ![Dark theme](screenshots/app-dark.png) |

| راه‌اندازی | نمایش تمام‌صفحه |
| --- | --- |
| ![Setup wizard](screenshots/setup-wizard.png) | ![Lightbox](screenshots/lightbox.png) |

## نصب در ۴ قدم (حدود ۵ دقیقه)

1. **دکمه آبی Deploy رو بزن** و با اکانت رایگان [Cloudflare](https://dash.cloudflare.com/sign-up) و [GitHub](https://github.com/signup) وارد شو.
2. **ربات تلگرام بساز:** به [@BotFather](https://t.me/BotFather) پیام بده، `/newbot` رو بزن، توکن رو نگه دار.
3. **کانال خصوصی بساز:** توی تلگرام یک کانال خصوصی بساز، رباتت رو ادمین کن و یک پیام «hi» بفرست.
4. **رمز بذار و تمومه!** آدرس سایتی که Cloudflare داده رو باز کن، توکن و کانال و رمز رو وارد کن.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/m0riii/imoments)

> ⚠️ **مهم:** از منوی `Import from Git` داخل کلادفلر نروید — مستقیم همین دکمه آبی **Deploy** را بزنید تا کلادفلر ریپوی قبلی گیت‌هابتان را پیش‌فرض نیاورد.
> ⚠️ بعد از Deploy سریع قدم ۴ رو کامل کن؛ تا وقتی رمز نذاشتی، صفحه راه‌اندازی بازه.

## چی داره؟

- 🖼️ گالری شیشه‌ای روشن و تیره، فارسی و انگلیسی
- 📱 نصب روی گوشی مثل اپ (PWA)
- 📁 آلبوم، علاقه‌مندی، جستجو، برچسب و توضیح
- 📤 آپلود با کشیدن و رها کردن، کیفیت اصلی حفظ می‌شه
- 🍎 عکس آیفون (HEIC) خودکار تبدیل می‌شه
- 🔒 رمز قفل، توکن ربات هیچ‌وقت به مرورگر نمی‌رسه

## خوبه بدونی

- هر فایل حداکثر **۲۰ مگابایت** (محدودیت تلگرام)؛ برای عکس و اسکرین‌شات کافیه.
- عکس‌ها روی سرور تلگرام هستن، ولی توی کانال خصوصی خودت و فقط با رمز خودت دیده می‌شن.
- Cloudflare رایگانه؛ برای استفاده شخصی هیچ هزینه‌ای نداره.

## برای برنامه‌نویس‌ها

<details>
<summary>جزئیات فنی، API و توسعه محلی</summary>

## 🧠 How it works

```
┌──────────────────────────┐        ┌───────────────────────────────────────┐
│  Browser (PWA)           │  /api  │  Cloudflare Worker  (src/worker.js)   │
│  public/index.html       ├───────►│  · session cookie (HMAC-SHA256)       │
│  public/app.js           │        │  · password hash (PBKDF2-SHA256)      │
│  public/styles.css       │◄───────│  · streams images, never leaks token  │
└──────────────────────────┘        └───────────────┬──────────┬────────────┘
                                                    │          │
                                         ┌──────────▼──┐   ┌───▼───────────────────────┐
                                         │  D1 (index) │   │ Telegram Bot API          │
                                         │  settings   │   │  sendDocument / getFile   │
                                         │  albums     │   │  deleteMessage            │
                                         │  photos     │   │  → your private channel   │
                                         └─────────────┘   └───────────────────────────┘
```

| File | Purpose |
| --- | --- |
| `src/worker.js` | Worker: router, auth, setup wizard API, Telegram calls, D1 queries, image proxy |
| `public/index.html` | App shell (login, wizard, gallery, lightbox, settings, album modal) |
| `public/app.js` | Vanilla JS front-end: i18n (FA/EN), theme, gallery, uploads (XHR progress), lightbox |
| `public/styles.css` | Liquid-glass design system — Icy Sky-Blue light / Obsidian-Emerald dark |
| `public/sw.js` | Service worker (app-shell cache; `/api/*` always network) |
| `public/manifest.webmanifest` | PWA manifest + icons |
| `public/fonts/` | `Vazirmatn.woff2` (Persian), `Inter-latin.woff2` + `Inter-latin-ext.woff2` (English) |
| `public/_headers` | CSP + security headers + long-term font caching |
| `migrations/0001_init.sql` | Same schema as the auto-init, for `wrangler d1 migrations apply` |

The Worker runs **`ensureSchema()` on the first API call** — tables + indexes are created and the 5 starter albums are seeded automatically, so you never need to run a migration by hand.

---

## 🔌 API overview (all under `/api`)

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/status` | public | `{ setupComplete, authenticated }` (+ bot/channel info after login) |
| `POST` | `/api/auth/login` | public | Unlock with password → sets the session cookie (5-try lockout) |
| `POST` | `/api/auth/logout` | public | Clears the cookie |
| `POST` | `/api/setup/bot` | setup only | Verify token via `getMe`, store bot username |
| `POST` | `/api/setup/channel/detect` | setup only | Scan `getUpdates` for a `-100…` channel post, verify admin rights |
| `POST` | `/api/setup/channel` | setup only | Manual channel ID fallback |
| `POST` | `/api/setup/password` | setup only | Hash password, create session secret, lock setup |
| `GET/POST` | `/api/albums` | owner | List (with counts, up to 3 preview photos per album, and `pinnedAlbums`) / create albums |
| `PATCH/DELETE` | `/api/albums/:id` | owner | Edit / delete an album (photos become unassigned — never deleted) |
| `POST` | `/api/album-pin` | owner | `{ albumId, pinned: true\|false }` — pin/unpin an album deck to the front |
| `GET` | `/api/photos` | owner | Filter: `album`, `favorites=1`, `q`, `sort=added`, `limit`, `offset` |
| `POST` | `/api/photos/upload` | owner | `multipart/form-data` (`files`, `albumId`, `meta`) → `sendDocument` → D1 |
| `GET` | `/api/photos/:id/file` | owner | Streams the photo (`?thumb=1` thumbnail, `?dl=1` attachment); token stays server-side |
| `PATCH` | `/api/photos/:id` | owner | Update `albumId`, `tags`, `caption`, `isFavorite`, `takenDate`, `filename` |
| `DELETE` | `/api/photos/:id` | owner | Deletes the Telegram message + D1 row |
| `GET` | `/api/export` | owner | Full index backup (JSON) |
| `POST` | `/api/import` | owner | Restore/merge an index backup |
| `GET` | `/api/month-meta` | owner | `{ monthLabels, pinnedMonths }` from D1 settings |
| `POST` | `/api/month-label` | owner | `{ month: "YYYY-MM", label }` — set/clear a month's custom label (empty clears) |
| `POST` | `/api/month-pin` | owner | `{ month: "YYYY-MM", pinned: true\|false }` — pin/unpin a month to the top |
| `POST` | `/api/settings/test` | owner | Live `getMe` + channel admin check |
| `POST` | `/api/settings/password` | owner | Change password (rotates the session secret) |

---

## 🛠 Local development

```bash
npm install
npx wrangler d1 create imoments-db     # optional — add the id to wrangler.toml, or let Wrangler use the name
npm run db:migrate:local                 # optional — the Worker auto-creates the schema
npm run dev                              # http://localhost:8787
```

Useful scripts (`package.json`):

```bash
npm run check                 # node --check on worker.js, app.js, sw.js
npm run db:migrate:remote     # optional D1 migration for the schema in migrations/
npm run deploy                # wrangler deploy
```

---

## 🔐 Privacy & security

- The **bot token**, **password hash**, **salt** and **session secret** exist only in your D1 `settings` table and are never returned by any API.
- The unlock password is hashed with **PBKDF2-SHA256, 100,000 iterations** and a random 128-bit salt. Login uses constant-time comparison.
- Sessions are `HttpOnly`, `SameSite=Lax`, signed with HMAC-SHA256 (30 days); changing the password rotates the secret and signs every browser out.
- Photo bytes are proxied through the Worker — no Telegram URL, and therefore no token, ever reaches the browser.
- Strict CSP + `nosniff`, no inline scripts, no third-party requests, no external fonts, no analytics. The one deliberate exception: when you upload a HEIC/HEIF or TIFF photo on a browser that cannot decode it natively, the page lazily loads the decoder (`heic-to`, or `UTIF` + `pako`) from `cdn.jsdelivr.net` — the photo itself is processed entirely in your browser and still goes straight to your Telegram channel.
- Everything runs in **your** Cloudflare account and **your** Telegram bot/channel. This repository contains zero secrets, tokens, emails or personal photos.

---

</details>

</div>

## License / مجوز

[MIT](LICENSE) © 2026 Mori — Made by Mori with ❤️
