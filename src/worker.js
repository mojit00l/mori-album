/**
 * iMoments (formerly Mori Album) — Unlimited Private Cloud Photo Album
 * Cloudflare Workers + D1 + a private Telegram channel (Bot API)
 *
 * Security model
 *  - The Telegram bot token and the password hash live only in D1 and are never sent to the browser.
 *  - The browser authenticates with an HttpOnly, SameSite=Lax HMAC-signed session cookie.
 *  - The unlock password is hashed with PBKDF2-SHA256 (100,000 iterations, random salt).
 *  - Photos are streamed through /api/photos/:id/file so Telegram file URLs (which embed the token) never leave the Worker.
 */

const TELEGRAM_API = 'https://api.telegram.org';
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // Telegram Bot API getFile download limit is 20 MB
const MAX_CAPTION_LEN = 1024;
const SESSION_DAYS = 30;
const PBKDF2_ITERATIONS = 100000;
const COOKIE_NAME = 'mori_session';
const LOGIN_MAX_FAILS = 5;
const LOGIN_LOCK_SECONDS = 300;
const APP_VERSION = '1.0.0';

const DEFAULT_ALBUMS = [
  { name: 'Travel', nameFa: 'سفرها', icon: '🌄', color: '#0ea5e9' },
  { name: 'Receipts & Docs', nameFa: 'رسید و اسناد', icon: '🧾', color: '#f59e0b' },
  { name: 'Work', nameFa: 'کار', icon: '💼', color: '#0f766e' },
  { name: 'Family', nameFa: 'خانواده', icon: '🏡', color: '#ec4899' },
  { name: 'Screenshots', nameFa: 'اسکرین‌شات', icon: '🖥️', color: '#10b981' }
];

const SCHEMA_STATEMENTS = [
  'CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)',
  'CREATE TABLE IF NOT EXISTS albums (' +
    'id INTEGER PRIMARY KEY AUTOINCREMENT, ' +
    'name TEXT NOT NULL, ' +
    'name_fa TEXT, ' +
    "icon TEXT NOT NULL DEFAULT '📁', " +
    "color TEXT NOT NULL DEFAULT '#0ea5e9', " +
    "created_at TEXT NOT NULL DEFAULT (datetime('now')))",
  'CREATE TABLE IF NOT EXISTS photos (' +
    'id INTEGER PRIMARY KEY AUTOINCREMENT, ' +
    'tg_file_id TEXT NOT NULL, ' +
    'tg_thumb_file_id TEXT, ' +
    'tg_message_id INTEGER, ' +
    'filename TEXT NOT NULL, ' +
    'mime_type TEXT, ' +
    'size_bytes INTEGER, ' +
    'width INTEGER, ' +
    'height INTEGER, ' +
    'album_id INTEGER, ' +
    "tags_json TEXT NOT NULL DEFAULT '[]', " +
    'is_favorite INTEGER NOT NULL DEFAULT 0, ' +
    'caption TEXT, ' +
    'taken_date TEXT, ' +
    'media_group_id TEXT, ' +
    "created_at TEXT NOT NULL DEFAULT (datetime('now')), " +
    'FOREIGN KEY (album_id) REFERENCES albums(id) ON DELETE SET NULL)',
  'CREATE INDEX IF NOT EXISTS idx_photos_album ON photos(album_id)',
  'CREATE INDEX IF NOT EXISTS idx_photos_favorite ON photos(is_favorite)',
  'CREATE INDEX IF NOT EXISTS idx_photos_created ON photos(created_at)',
  'CREATE INDEX IF NOT EXISTS idx_photos_taken ON photos(taken_date)'
];

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

const encoder = new TextEncoder();

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

class TgError extends Error {
  constructor(description, code) {
    super(description || 'Telegram API error');
    this.description = description || 'Telegram API error';
    this.code = code || 400;
  }
}

function json(data, init) {
  const opts = init || {};
  const headers = new Headers(opts.headers || {});
  headers.set('Content-Type', 'application/json; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  headers.set('X-Content-Type-Options', 'nosniff');
  return new Response(JSON.stringify(data), { status: opts.status || 200, headers });
}

function isHttps(request) {
  try {
    return new URL(request.url).protocol === 'https:';
  } catch (e) {
    return false;
  }
}

function toInt(value, fallback) {
  const n = parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
}

function nowIso() {
  return new Date().toISOString();
}

function escapeLike(value) {
  return String(value).replace(/[\\%_]/g, function (m) { return '\\' + m; });
}

function sanitizeTags(input) {
  let list = input;
  if (typeof list === 'string') list = list.split(',');
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (let i = 0; i < list.length; i++) {
    let t = String(list[i] == null ? '' : list[i]).trim().replace(/^#+/, '').trim();
    if (!t) continue;
    if (t.length > 32) t = t.slice(0, 32);
    const k = t.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(t);
    if (out.length >= 20) break;
  }
  return out;
}

function safeFilename(name) {
  let n = String(name == null ? 'photo' : name).replace(/[\\/\r\n\t]/g, '_').trim();
  if (!n) n = 'photo';
  if (n.length > 180) {
    const dot = n.lastIndexOf('.');
    const ext = dot > 0 && n.length - dot <= 12 ? n.slice(dot) : '';
    n = n.slice(0, 180 - ext.length) + ext;
  }
  return n;
}

const SAFE_INLINE_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/bmp'];
function guessMime(filePath, fallback) {
  if (fallback && SAFE_INLINE_MIME.indexOf(String(fallback).toLowerCase()) !== -1) return fallback;
  const p = String(filePath || '').toLowerCase().split('?')[0];
  if (p.endsWith('.jpg') || p.endsWith('.jpeg')) return 'image/jpeg';
  if (p.endsWith('.png')) return 'image/png';
  if (p.endsWith('.webp')) return 'image/webp';
  if (p.endsWith('.gif')) return 'image/gif';
  if (p.endsWith('.mp4')) return 'video/mp4';
  if (p.endsWith('.pdf')) return 'application/pdf';
  return fallback || 'application/octet-stream';
}

// ---------------------------------------------------------------------------
// Crypto helpers (Web Crypto — available in Workers)
// ---------------------------------------------------------------------------

function bytesToHex(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i++) {
    s += bytes[i].toString(16).padStart(2, '0');
  }
  return s;
}

function hexToBytes(hex) {
  const clean = String(hex || '');
  const out = new Uint8Array(Math.floor(clean.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.substr(i * 2, 2), 16);
  }
  return out;
}

function randomBytes(n) {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  return b;
}

function randomHex(n) {
  return bytesToHex(randomBytes(n));
}

function b64url(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function pbkdf2Hash(password, saltBytes, iterations) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(String(password)), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBytes, iterations: iterations, hash: 'SHA-256' },
    key,
    256
  );
  return bytesToHex(new Uint8Array(bits));
}

function timingSafeEqualStr(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const ea = encoder.encode(a);
  const eb = encoder.encode(b);
  if (ea.length !== eb.length) return false;
  let diff = 0;
  for (let i = 0; i < ea.length; i++) diff |= ea[i] ^ eb[i];
  return diff === 0;
}

async function hmacSign(secret, message) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(message));
  return b64url(new Uint8Array(sig));
}

// ---------------------------------------------------------------------------
// D1 helpers
// ---------------------------------------------------------------------------

let schemaPromise = null;

async function ensureSchema(db) {
  if (!schemaPromise) {
    schemaPromise = initSchema(db).catch(function (err) {
      schemaPromise = null;
      throw err;
    });
  }
  return schemaPromise;
}

async function initSchema(db) {
  // db.batch() takes one prepared statement per item, so every DDL statement is kept as its own string.
  await db.batch(SCHEMA_STATEMENTS.map(function (sql) { return db.prepare(sql); }));
  // Telegram media groups (album posts) are linked by media_group_id. Databases created before
  // this column existed get it added here; "duplicate column name" on newer ones is expected.
  try {
    await db.prepare('ALTER TABLE photos ADD COLUMN media_group_id TEXT').run();
  } catch (e) { /* column already exists */ }
  try {
    await db.prepare('CREATE INDEX IF NOT EXISTS idx_photos_media_group ON photos(media_group_id)').run();
  } catch (e) { /* index is an optimization only */ }
  const row = await db.prepare('SELECT COUNT(*) AS n FROM albums').first();
  const count = row && typeof row.n === 'number' ? row.n : 0;
  if (count === 0) {
    const stmts = DEFAULT_ALBUMS.map(function (a) {
      return db.prepare('INSERT INTO albums (name, name_fa, icon, color) VALUES (?, ?, ?, ?)').bind(a.name, a.nameFa, a.icon, a.color);
    });
    if (stmts.length) await db.batch(stmts);
  }
}

async function getSetting(db, key) {
  const row = await db.prepare('SELECT value FROM settings WHERE key = ?').bind(key).first();
  return row && row.value != null ? row.value : null;
}

async function setSetting(db, key, value) {
  await db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  ).bind(key, value == null ? null : String(value)).run();
}

async function delSetting(db, key) {
  await db.prepare('DELETE FROM settings WHERE key = ?').bind(key).run();
}

// ---------------------------------------------------------------------------
// Month metadata: custom month labels + pinned months
// Stored in the existing settings table (no schema migration):
//   month_labels  -> JSON object { "2026-12": "Birthday" }
//   pinned_months -> JSON array  [ "2026-11" ]
// ---------------------------------------------------------------------------

const MONTH_KEY_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const MONTH_PINNED_LIMIT = 600;

function parseMonthLabels(raw) {
  if (!raw) return {};
  let obj;
  try {
    obj = JSON.parse(raw);
  } catch (e) {
    return {};
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
  const out = {};
  const keys = Object.keys(obj);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (!MONTH_KEY_RE.test(k)) continue;
    if (typeof obj[k] !== 'string') continue;
    const v = obj[k].replace(/\s+/g, ' ').trim().slice(0, 60);
    if (v) out[k] = v;
  }
  return out;
}

function parsePinnedMonths(raw) {
  if (!raw) return [];
  let arr;
  try {
    arr = JSON.parse(raw);
  } catch (e) {
    return [];
  }
  if (!Array.isArray(arr)) return [];
  const out = [];
  const seen = {};
  for (let i = 0; i < arr.length; i++) {
    const m = String(arr[i] == null ? '' : arr[i]).trim();
    if (!MONTH_KEY_RE.test(m) || seen[m]) continue;
    seen[m] = true;
    out.push(m);
    if (out.length >= MONTH_PINNED_LIMIT) break;
  }
  return out;
}

async function getMonthLabels(db) {
  return parseMonthLabels(await getSetting(db, 'month_labels'));
}

async function getPinnedMonths(db) {
  return parsePinnedMonths(await getSetting(db, 'pinned_months'));
}

async function handleGetMonthMeta(request, env) {
  const db = env.DB;
  return json({
    monthLabels: monthLabels,
    pinnedMonths: pinnedMonths
  });
}

async function handleSetMonthLabel(request, env) {
  const db = env.DB;
  const body = await readJsonBody(request);
  const month = String(body.month == null ? '' : body.month).trim();
  if (!MONTH_KEY_RE.test(month)) {
    throw new HttpError(400, 'Month must look like YYYY-MM (for example 2026-12).');
  }
  const label = String(body.label == null ? '' : body.label).replace(/\s+/g, ' ').trim().slice(0, 60);
  const labels = await getMonthLabels(db);
  if (label) labels[month] = label; else delete labels[month];
  if (Object.keys(labels).length) await setSetting(db, 'month_labels', JSON.stringify(labels));
  else await delSetting(db, 'month_labels');
  return json({
    ok: true,
    month: month,
    label: label,
    monthLabels: labels,
    pinnedMonths: await getPinnedMonths(db)
  });
}

async function handleSetMonthPin(request, env) {
  const db = env.DB;
  const body = await readJsonBody(request);
  const month = String(body.month == null ? '' : body.month).trim();
  if (!MONTH_KEY_RE.test(month)) {
    throw new HttpError(400, 'Month must look like YYYY-MM (for example 2026-12).');
  }
  const pinned = body.pinned === true || body.pinned === 1 || body.pinned === '1' || body.pinned === 'true';
  let list = await getPinnedMonths(db);
  if (pinned) {
    if (list.indexOf(month) === -1) list.push(month);
    list.sort();
    list.reverse();
  } else {
    list = list.filter(function (m) { return m !== month; });
  }
  list = list.slice(0, MONTH_PINNED_LIMIT);
  if (list.length) await setSetting(db, 'pinned_months', JSON.stringify(list));
  else await delSetting(db, 'pinned_months');
  return json({
    ok: true,
    month: month,
    pinned: pinned,
    pinnedMonths: list,
    monthLabels: await getMonthLabels(db)
  });
}

// ---------------------------------------------------------------------------
// Album pins (stored in settings as pinned_albums -> JSON array of album ids)
// ---------------------------------------------------------------------------

const ALBUM_PINNED_LIMIT = 60;

function parsePinnedAlbums(raw) {
  if (!raw) return [];
  let arr;
  try {
    arr = JSON.parse(raw);
  } catch (e) {
    return [];
  }
  if (!Array.isArray(arr)) return [];
  const out = [];
  for (let i = 0; i < arr.length; i++) {
    const n = toInt(arr[i], -1);
    if (n < 0 || out.indexOf(n) !== -1) continue;
    out.push(n);
    if (out.length >= ALBUM_PINNED_LIMIT) break;
  }
  return out;
}

async function getPinnedAlbums(db) {
  return parsePinnedAlbums(await getSetting(db, 'pinned_albums'));
}

async function savePinnedAlbums(db, list) {
  if (list.length) await setSetting(db, 'pinned_albums', JSON.stringify(list.slice(0, ALBUM_PINNED_LIMIT)));
  else await delSetting(db, 'pinned_albums');
}

async function handleSetAlbumPin(request, env) {
  const db = env.DB;
  const body = await readJsonBody(request);
  const albumId = toInt(body.albumId, -1);
  if (albumId < 0) throw new HttpError(400, 'Choose an album to pin.');
  const album = await db.prepare('SELECT id FROM albums WHERE id = ?').bind(albumId).first();
  if (!album) throw new HttpError(404, 'Album not found');
  const pinned = body.pinned === true || body.pinned === 1 || body.pinned === '1' || body.pinned === 'true';
  let list = await getPinnedAlbums(db);
  if (pinned) {
    list = list.filter(function (x) { return x !== albumId; });
    list.unshift(albumId);
  } else {
    list = list.filter(function (x) { return x !== albumId; });
  }
  list = list.slice(0, ALBUM_PINNED_LIMIT);
  await savePinnedAlbums(db, list);
  return json({ ok: true, albumId: albumId, pinned: pinned, pinnedAlbums: list });
}

// ---------------------------------------------------------------------------
// Session (HMAC-signed cookie, secret lives in D1 settings)
// ---------------------------------------------------------------------------

function getCookie(request, name) {
  const header = request.headers.get('Cookie') || '';
  const parts = header.split(';');
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i].trim();
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq) === name) {
      try { return decodeURIComponent(part.slice(eq + 1)); } catch (e) { return null; }
    }
  }
  return null;
}

async function buildSessionCookie(db, secure) {
  const secret = await getSetting(db, 'session_secret');
  if (!secret) throw new HttpError(500, 'Session secret missing');
  const exp = Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000;
  const sig = await hmacSign(secret, 'mori-album-session:' + exp);
  const value = encodeURIComponent(exp + '.' + sig);
  return COOKIE_NAME + '=' + value + '; HttpOnly; SameSite=Lax; Path=/; Max-Age=' + (SESSION_DAYS * 24 * 60 * 60) + (secure ? '; Secure' : '');
}

function clearSessionCookie(secure) {
  return COOKIE_NAME + '=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0' + (secure ? '; Secure' : '');
}

async function isAuthenticated(request, db) {
  const raw = getCookie(request, COOKIE_NAME);
  if (!raw) return false;
  const parts = raw.split('.');
  if (parts.length !== 2) return false;
  const exp = Number(parts[0]);
  if (!Number.isFinite(exp) || exp < Date.now()) return false;
  const secret = await getSetting(db, 'session_secret');
  if (!secret) return false;
  const expected = await hmacSign(secret, 'mori-album-session:' + exp);
  return timingSafeEqualStr(expected, parts[1]);
}

// ---------------------------------------------------------------------------
// Telegram helpers
// ---------------------------------------------------------------------------

async function tg(token, method, params, isGet) {
  let url = TELEGRAM_API + '/bot' + token + '/' + method;
  const init = { method: 'POST' };
  if (isGet) {
    const qs = new URLSearchParams();
    const keys = Object.keys(params || {});
    for (let i = 0; i < keys.length; i++) {
      const v = params[keys[i]];
      qs.append(keys[i], typeof v === 'object' ? JSON.stringify(v) : String(v));
    }
    const q = qs.toString();
    if (q) url += '?' + q;
    init.method = 'GET';
  } else {
    init.headers = { 'Content-Type': 'application/json' };
    init.body = JSON.stringify(params || {});
  }
  const res = await fetch(url, init);
  let data = null;
  try {
    data = await res.json();
  } catch (e) {
    data = null;
  }
  if (!data) throw new TgError('Telegram returned an unreadable response (HTTP ' + res.status + ')', res.status);
  if (!data.ok) throw new TgError(data.description || 'Telegram API error', data.error_code || res.status);
  return data.result;
}

function friendlyTelegramError(err) {
  const raw = (err && (err.description || err.message)) || 'Telegram error';
  const d = String(raw).toLowerCase();
  if (d.indexOf('unauthorized') !== -1) {
    return 'Invalid bot token. Copy the complete token from @BotFather and try again.';
  }
  if (d.indexOf('chat not found') !== -1) {
    return 'Channel not found. Make sure the bot is an Admin of that channel and the ID starts with -100.';
  }
  if (d.indexOf('chat_admin_required') !== -1 || d.indexOf('not enough rights') !== -1 || d.indexOf('need administrator rights') !== -1 || d.indexOf('bot is not a member') !== -1 || d.indexOf('bot was kicked') !== -1) {
    return 'The bot needs to be an Admin of the channel with "Post messages" and "Delete messages" permissions. Add it in Channel settings → Administrators, then try again.';
  }
  if (d.indexOf('file is too big') !== -1) {
    return 'This file is larger than the Telegram Bot API 20 MB download limit, so it cannot be served back. Please use a file under 20 MB.';
  }
  if (d.indexOf('webhook') !== -1) {
    return 'This bot has a webhook set, so channel auto-detect (getUpdates) is blocked. Remove the webhook in @BotFather (or use the manual Channel ID field).';
  }
  if (d.indexOf('too many requests') !== -1 || d.indexOf('retry after') !== -1) {
    return 'Telegram is rate-limiting requests right now. Wait a few seconds and try again.';
  }
  if (d.indexOf('message to delete not found') !== -1) {
    return 'This message was already removed from the channel.';
  }
  if (d.indexOf('request entity too large') !== -1) {
    return 'The file is too large for Telegram Bot API upload. Keep files under 20 MB.';
  }
  return 'Telegram error: ' + raw;
}

async function requireBotToken(db) {
  const token = await getSetting(db, 'bot_token');
  if (!token) throw new HttpError(400, 'Connect your Telegram bot first (Step 1).');
  return token;
}

async function verifyChannelAccess(token, channelId) {
  const me = await tg(token, 'getMe');
  const chat = await tg(token, 'getChat', { chat_id: channelId }, true);
  let member = null;
  try {
    member = await tg(token, 'getChatMember', { chat_id: channelId, user_id: me.id }, true);
  } catch (e) {
    member = null;
  }
  if (chat.type !== 'channel' || chat.username) {
    throw new TgError('This channel is public. iMoments needs a private channel (no public username) so your photos stay private.', 403);
  }
  const isOwner = member && member.status === 'creator';
  const isAdmin = member && member.status === 'administrator' && member.can_post_messages !== false;
  if (!isOwner && !isAdmin) {
    throw new TgError('The bot is not an Admin of this channel yet. Add the bot as an Admin with "Post messages" and "Delete messages" permissions, then try again.', 403);
  }
  return { title: chat.title || chat.username || 'Private Channel', username: chat.username || null };
}

async function detectChannel(token) {
  let updates = [];
  try {
    updates = await tg(token, 'getUpdates', {
      limit: 100,
      timeout: 0,
      allowed_updates: ['channel_post', 'my_chat_member', 'message']
    });
  } catch (err) {
    throw err;
  }
  if (!Array.isArray(updates)) updates = [];
  const candidates = [];
  for (let i = updates.length - 1; i >= 0; i--) {
    const u = updates[i] || {};
    const chat =
      (u.channel_post && u.channel_post.chat) ||
      (u.my_chat_member && u.my_chat_member.chat) ||
      (u.message && u.message.chat) ||
      null;
    if (chat && chat.type === 'channel' && String(chat.id).indexOf('-100') === 0) {
      candidates.push(chat);
    }
  }
  if (!candidates.length) return null;
  // Try the newest candidate first; if the bot is not an admin of it, fall back to the next one.
  let lastErr = null;
  for (let i = 0; i < candidates.length; i++) {
    const chat = candidates[i];
    try {
      const info = await verifyChannelAccess(token, String(chat.id));
      return { channelId: String(chat.id), channelTitle: info.title };
    } catch (err) {
      lastErr = err;
      if (!(err instanceof TgError)) throw err;
    }
  }
  if (lastErr) throw lastErr;
  return null;
}

// ---------------------------------------------------------------------------
// Row mappers
// ---------------------------------------------------------------------------

function parseTags(tagsJson) {
  try {
    const t = JSON.parse(tagsJson || '[]');
    return Array.isArray(t) ? t : [];
  } catch (e) {
    return [];
  }
}

function mapPhoto(row) {
  return {
    id: row.id,
    filename: row.filename,
    mimeType: row.mime_type || '',
    sizeBytes: row.size_bytes || 0,
    width: row.width || null,
    height: row.height || null,
    albumId: row.album_id == null ? null : row.album_id,
    tags: parseTags(row.tags_json),
    isFavorite: !!row.is_favorite,
    caption: row.caption && row.caption.indexOf('__group__:') === 0 ? '' : (row.caption || ''),
    takenDate: row.taken_date || null,
    createdAt: row.created_at
  };
}

function mapAlbum(row) {
  return {
    id: row.id,
    name: row.name,
    nameFa: row.name_fa || '',
    icon: row.icon || '📁',
    color: row.color || '#0ea5e9',
    createdAt: row.created_at,
    count: typeof row.count === 'number' ? row.count : 0
  };
}

// ---------------------------------------------------------------------------
// API handlers
// ---------------------------------------------------------------------------

async function handleStatus(request, env) {
  const db = env.DB;
  await ensureSchema(db);
  const complete = (await getSetting(db, 'setup_complete')) === '1';
  if (!complete) {
    const botToken = await getSetting(db, 'bot_token');
    const botUsername = await getSetting(db, 'bot_username');
    const channelId = await getSetting(db, 'channel_id');
    const channelTitle = await getSetting(db, 'channel_title');
    return json({
      app: 'mori-album',
      version: APP_VERSION,
      setupComplete: false,
      authenticated: false,
      setup: {
        botConnected: !!botToken,
        botUsername: botToken ? botUsername || '' : '',
        channelConnected: !!channelId,
        channelId: channelId || '',
        channelTitle: channelTitle || ''
      }
    });
  }
  const authed = await isAuthenticated(request, db);
  if (!authed) {
    return json({ app: 'mori-album', version: APP_VERSION, setupComplete: true, authenticated: false });
  }
  return json({
    app: 'mori-album',
    version: APP_VERSION,
    setupComplete: true,
    authenticated: true,
    botUsername: (await getSetting(db, 'bot_username')) || '',
    channelId: (await getSetting(db, 'channel_id')) || '',
    channelTitle: (await getSetting(db, 'channel_title')) || '',
    monthLabels: await getMonthLabels(db),
    pinnedMonths: await getPinnedMonths(db)
  });
}

async function handleLogin(request, env) {
  const db = env.DB;
  await ensureSchema(db);
  const complete = (await getSetting(db, 'setup_complete')) === '1';
  if (!complete) throw new HttpError(400, 'Setup is not complete yet.');

  const clientIp = request.headers.get('CF-Connecting-IP') || 'unknown';
  const lockKey = 'login_locked_until:' + clientIp;
  const failKey = 'login_fail_count:' + clientIp;
  const lockedUntil = toInt(await getSetting(db, lockKey), 0);
  if (lockedUntil > Date.now()) {
    const wait = Math.ceil((lockedUntil - Date.now()) / 1000);
    return json({ error: 'Too many wrong attempts. Try again in ' + wait + ' seconds.', retryAfter: wait }, { status: 429 });
  }

  let body = {};
  try {
    body = await request.json();
  } catch (e) {
    throw new HttpError(400, 'Invalid JSON body');
  }
  if (!body || typeof body !== 'object') throw new HttpError(400, 'Invalid JSON body');
  const password = typeof body.password === 'string' ? body.password : '';
  if (!password) throw new HttpError(400, 'Enter your password.');

  const saltHex = await getSetting(db, 'password_salt');
  const hashHex = await getSetting(db, 'password_hash');
  if (!saltHex || !hashHex) throw new HttpError(500, 'Password is not configured.');

  const computed = await pbkdf2Hash(password, hexToBytes(saltHex), PBKDF2_ITERATIONS);
  if (!timingSafeEqualStr(computed, hashHex)) {
    const fails = toInt(await getSetting(db, failKey), 0) + 1;
    if (fails >= LOGIN_MAX_FAILS) {
      await setSetting(db, lockKey, String(Date.now() + LOGIN_LOCK_SECONDS * 1000));
      await setSetting(db, failKey, '0');
      return json({ error: 'Too many wrong attempts. Locked for ' + Math.ceil(LOGIN_LOCK_SECONDS / 60) + ' minutes.', retryAfter: LOGIN_LOCK_SECONDS }, { status: 429 });
    }
    await setSetting(db, failKey, String(fails));
    const left = LOGIN_MAX_FAILS - fails;
    return json({ error: 'Wrong password. ' + left + ' attempt' + (left === 1 ? '' : 's') + ' left.' }, { status: 401 });
  }
  await setSetting(db, failKey, '0');
  await delSetting(db, lockKey);
  const cookie = await buildSessionCookie(db, isHttps(request));
  return json({ ok: true }, { headers: { 'Set-Cookie': cookie } });
}

async function handleLogout(request) {
  return json({ ok: true }, { headers: { 'Set-Cookie': clearSessionCookie(isHttps(request)) } });
}

async function requireSetupUnlocked(request, db) {
  const complete = (await getSetting(db, 'setup_complete')) === '1';
  if (complete) {
    const authed = await isAuthenticated(request, db);
    if (!authed) throw new HttpError(403, 'Setup is locked. Sign in as the owner to change these settings.');
  }
}

async function handleSetupBot(request, env) {
  const db = env.DB;
  await ensureSchema(db);
  await requireSetupUnlocked(request, db);
  let body = {};
  try {
    body = await request.json();
  } catch (e) {
    throw new HttpError(400, 'Invalid JSON body');
  }
  if (!body || typeof body !== 'object') throw new HttpError(400, 'Invalid JSON body');
  const token = String(body.token || '').trim();
  if (token.length < 20 || token.indexOf(':') < 1) {
    throw new HttpError(400, 'That does not look like a Telegram bot token. It looks like 123456789:AAH...');
  }
  let me;
  try {
    me = await tg(token, 'getMe');
  } catch (err) {
    if (err instanceof TgError) throw new HttpError(400, friendlyTelegramError(err));
    throw err;
  }
  if (!me || !me.username) throw new HttpError(400, 'Telegram did not return a bot username for this token.');
  const previousToken = await getSetting(db, 'bot_token');
  const newBotId = token.split(':')[0];
  if (previousToken && previousToken.split(':')[0] !== newBotId) {
    const photoCount = await db.prepare('SELECT COUNT(*) AS c FROM photos').first();
    if (photoCount && photoCount.c > 0) {
      throw new HttpError(400, 'You already have photos stored with the current bot. A different bot cannot read them, so switching bots is blocked to protect your album.');
    }
    // A different bot cannot post to a channel the old bot was added to.
    await delSetting(db, 'channel_id');
    await delSetting(db, 'channel_title');
  }
  await setSetting(db, 'bot_token', token);
  await setSetting(db, 'bot_username', me.username);
  return json({ ok: true, botUsername: me.username, botName: me.first_name || me.username });
}

async function handleSetupDetect(request, env) {
  const db = env.DB;
  await ensureSchema(db);
  await requireSetupUnlocked(request, db);
  const token = await requireBotToken(db);
  let found = null;
  try {
    found = await detectChannel(token);
  } catch (err) {
    if (err instanceof TgError) throw new HttpError(400, friendlyTelegramError(err));
    throw err;
  }
  if (!found) {
    throw new HttpError(404, 'No channel activity found yet. Create a private channel, add your bot as Admin, then send any message (like "hi") in the channel and tap Auto-Detect again.');
  }
  await setSetting(db, 'channel_id', found.channelId);
  await setSetting(db, 'channel_title', found.channelTitle);
  return json({ ok: true, channelId: found.channelId, channelTitle: found.channelTitle });
}

async function handleSetupChannel(request, env) {
  const db = env.DB;
  await ensureSchema(db);
  await requireSetupUnlocked(request, db);
  const token = await requireBotToken(db);
  let body = {};
  try {
    body = await request.json();
  } catch (e) {
    throw new HttpError(400, 'Invalid JSON body');
  }
  const channelId = String(body.channelId || '').trim();
  if (!/^-100\d{5,}$/.test(channelId)) {
    throw new HttpError(400, 'A private channel ID starts with -100 followed by digits (for example -1001234567890).');
  }
  let info;
  try {
    info = await verifyChannelAccess(token, channelId);
  } catch (err) {
    if (err instanceof TgError) throw new HttpError(400, friendlyTelegramError(err));
    throw err;
  }
  await setSetting(db, 'channel_id', channelId);
  await setSetting(db, 'channel_title', info.title);
  return json({ ok: true, channelId: channelId, channelTitle: info.title });
}

async function handleSetupPassword(request, env) {
  const db = env.DB;
  await ensureSchema(db);
  await requireSetupUnlocked(request, db);
  const token = await getSetting(db, 'bot_token');
  const channelId = await getSetting(db, 'channel_id');
  if (!token) throw new HttpError(400, 'Connect your Telegram bot first (Step 1).');
  if (!channelId) throw new HttpError(400, 'Connect your private channel first (Step 2).');

  let body = {};
  try {
    body = await request.json();
  } catch (e) {
    throw new HttpError(400, 'Invalid JSON body');
  }
  if (!body || typeof body !== 'object') throw new HttpError(400, 'Invalid JSON body');
  const password = typeof body.password === 'string' ? body.password : '';
  if (password.length < 8) throw new HttpError(400, 'Choose a password with at least 8 characters.');

  const saltHex = randomHex(16);
  const hash = await pbkdf2Hash(password, hexToBytes(saltHex), PBKDF2_ITERATIONS);
  await setSetting(db, 'password_salt', saltHex);
  await setSetting(db, 'password_hash', hash);
  await setSetting(db, 'session_secret', randomHex(32));
  await setSetting(db, 'setup_complete', '1');
  await ensureWebhook(request, db);
  await delSetting(db, 'login_locked_until');
  const cookie = await buildSessionCookie(db, isHttps(request));
  return json({ ok: true }, { headers: { 'Set-Cookie': cookie } });
}

async function requireAuth(request, env) {
  const db = env.DB;
  await ensureSchema(db);
  const complete = (await getSetting(db, 'setup_complete')) === '1';
  if (!complete) throw new HttpError(401, 'Setup is not complete yet.');
  const authed = await isAuthenticated(request, db);
  if (!authed) throw new HttpError(401, 'Unauthorized. Unlock the album first.');
}

async function handleListAlbums(request, env) {
  const db = env.DB;
  const rows = await db.prepare(
    'SELECT a.*, (SELECT COUNT(*) FROM photos p WHERE p.album_id = a.id) AS count FROM albums a ORDER BY a.id ASC'
  ).all();
  const albums = (rows.results || []).map(mapAlbum);
  // Up to 3 preview photos per album (newest first) for the fanned album decks.
  const previews = {};
  try {
    const pv = await db.prepare(
      'SELECT r.id, r.filename, r.mime_type, r.album_id FROM (' +
        'SELECT p.id, p.filename, p.mime_type, p.album_id, ' +
        'ROW_NUMBER() OVER (PARTITION BY p.album_id ORDER BY COALESCE(p.taken_date, substr(p.created_at, 1, 10)) DESC, p.id DESC) AS rn ' +
        'FROM photos p WHERE p.album_id IS NOT NULL' +
      ') r WHERE r.rn <= 3 ORDER BY r.album_id ASC, r.rn ASC'
    ).all();
    const list = pv.results || [];
    for (let i = 0; i < list.length; i++) {
      const pr = list[i];
      const key = String(pr.album_id);
      if (!previews[key]) previews[key] = [];
      previews[key].push({ id: pr.id, filename: pr.filename, mimeType: pr.mime_type || '' });
    }
  } catch (e) {
    // Preview photos are a progressive enhancement — album lists still work without them.
  }
  for (let i = 0; i < albums.length; i++) {
    albums[i].previews = previews[String(albums[i].id)] || [];
  }
  return json({ albums: albums, pinnedAlbums: await getPinnedAlbums(db) });
}

async function readJsonBody(request) {
  try {
    return await request.json();
  } catch (e) {
    throw new HttpError(400, 'Invalid JSON body');
  }
}

function cleanAlbumPayload(body) {
  const name = String(body.name == null ? '' : body.name).trim().slice(0, 60);
  const nameFa = String(body.nameFa == null ? '' : body.nameFa).trim().slice(0, 60);
  let icon = String(body.icon == null ? '' : body.icon).trim();
  if (!icon) icon = '📁';
  if (icon.length > 8) icon = Array.from(icon).slice(0, 2).join('');
  let color = String(body.color == null ? '' : body.color).trim();
  if (!/^#[0-9a-fA-F]{3,8}$/.test(color)) color = '#0ea5e9';
  return { name: name, nameFa: nameFa, icon: icon, color: color };
}

async function handleCreateAlbum(request, env) {
  const db = env.DB;
  const body = await readJsonBody(request);
  const a = cleanAlbumPayload(body);
  if (!a.name) throw new HttpError(400, 'Album name is required.');
  const res = await db.prepare('INSERT INTO albums (name, name_fa, icon, color, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind(a.name, a.nameFa || null, a.icon, a.color, nowIso()).run();
  const id = res.meta && res.meta.last_row_id ? res.meta.last_row_id : null;
  const row = await db.prepare('SELECT a.*, 0 AS count FROM albums a WHERE a.id = ?').bind(id).first();
  return json({ album: mapAlbum(row) }, { status: 201 });
}

async function handleUpdateAlbum(request, env, id) {
  const db = env.DB;
  const existing = await db.prepare('SELECT * FROM albums WHERE id = ?').bind(id).first();
  if (!existing) throw new HttpError(404, 'Album not found');
  const body = await readJsonBody(request);
  const merged = {
    name: body.name == null ? existing.name : body.name,
    nameFa: body.nameFa == null ? existing.name_fa || '' : body.nameFa,
    icon: body.icon == null ? existing.icon : body.icon,
    color: body.color == null ? existing.color : body.color
  };
  const a = cleanAlbumPayload(merged);
  if (!a.name) throw new HttpError(400, 'Album name is required.');
  await db.prepare('UPDATE albums SET name = ?, name_fa = ?, icon = ?, color = ? WHERE id = ?')
    .bind(a.name, a.nameFa || null, a.icon, a.color, id).run();
  const row = await db.prepare('SELECT a.*, (SELECT COUNT(*) FROM photos p WHERE p.album_id = a.id) AS count FROM albums a WHERE a.id = ?').bind(id).first();
  return json({ album: mapAlbum(row) });
}

async function handleDeleteAlbum(request, env, id) {
  const db = env.DB;
  const existing = await db.prepare('SELECT id FROM albums WHERE id = ?').bind(id).first();
  if (!existing) throw new HttpError(404, 'Album not found');
  await db.batch([
    db.prepare('UPDATE photos SET album_id = NULL WHERE album_id = ?').bind(id),
    db.prepare('DELETE FROM albums WHERE id = ?').bind(id)
  ]);
  const pinned = await getPinnedAlbums(db);
  if (pinned.indexOf(id) !== -1) {
    await savePinnedAlbums(db, pinned.filter(function (x) { return x !== id; }));
  }
  return json({ ok: true });
}

async function handleListPhotos(request, env) {
  const db = env.DB;
  const url = new URL(request.url);
  const sp = url.searchParams;
  const where = [];
  const params = [];

  const albumParam = sp.get('album');
  if (albumParam) {
    const albumId = toInt(albumParam, -1);
    if (albumId >= 0) {
      where.push('album_id = ?');
      params.push(albumId);
    }
  }
  if (sp.get('favorites') === '1') where.push('is_favorite = 1');
  const monthLabels = await getMonthLabels(db);
  const pinnedMonths = await getPinnedMonths(db);
  const q = (sp.get('q') || '').trim();
  if (q) {
    const qClean = q.slice(0, 80);
    const normFa = function (s) {
      return String(s || '').toLowerCase()
        .replace(/\u064a/g, '\u06cc')
        .replace(/\u0643/g, '\u06a9')
        .replace(/\u200c/g, ' ')
        .replace(/\s+/g, ' ').trim();
    };
    const qNorm = normFa(qClean);
    const qVariants = [qClean];
    const qFa = qClean.replace(/\u064a/g, '\u06cc').replace(/\u0643/g, '\u06a9');
    const qAr = qClean.replace(/\u06cc/g, '\u064a').replace(/\u06a9/g, '\u0643');
    if (qVariants.indexOf(qFa) === -1) qVariants.push(qFa);
    if (qVariants.indexOf(qAr) === -1) qVariants.push(qAr);

    const orParts = [];
    for (let vi = 0; vi < qVariants.length; vi++) {
      const like = '%' + escapeLike(qVariants[vi]) + '%';
      orParts.push("filename LIKE ? ESCAPE '\\'");
      orParts.push("IFNULL(caption, '') LIKE ? ESCAPE '\\'");
      orParts.push("tags_json LIKE ? ESCAPE '\\'");
      params.push(like, like, like);
    }

    // Also match month label tags (e.g. "تولد مسعود ۱۴۰۵")
    const matchedMonths = [];
    const mKeys = Object.keys(monthLabels || {});
    for (let mi = 0; mi < mKeys.length; mi++) {
      if (qNorm && normFa(monthLabels[mKeys[mi]]).indexOf(qNorm) !== -1) {
        matchedMonths.push(mKeys[mi]);
      }
    }
    if (matchedMonths.length) {
      orParts.push("substr(COALESCE(taken_date, substr(created_at, 1, 10)), 1, 7) IN (" + matchedMonths.map(function () { return '?'; }).join(',') + ")");
      for (let mi = 0; mi < matchedMonths.length; mi++) params.push(matchedMonths[mi]);
    }

    // Also match album names (e.g. "خانه مامان آذر ۱۴۰۵", "Mahsa&Mori Party")
    const albumRows = await db.prepare('SELECT id, name, name_fa FROM albums').all();
    const matchedAlbums = [];
    const aList = albumRows.results || [];
    for (let ai = 0; ai < aList.length; ai++) {
      const a = aList[ai];
      if (qNorm && (normFa(a.name).indexOf(qNorm) !== -1 || normFa(a.name_fa).indexOf(qNorm) !== -1)) {
        matchedAlbums.push(a.id);
      }
    }
    if (matchedAlbums.length) {
      orParts.push("album_id IN (" + matchedAlbums.map(function () { return '?'; }).join(',') + ")");
      for (let ai = 0; ai < matchedAlbums.length; ai++) params.push(matchedAlbums[ai]);
    }

    where.push('(' + orParts.join(' OR ') + ')');
  }
  const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const sort = sp.get('sort') === 'added' ? 'added' : 'taken';
  const orderSql = sort === 'added'
    ? 'ORDER BY created_at DESC, id DESC'
    : "ORDER BY COALESCE(taken_date, substr(created_at, 1, 10)) DESC, id DESC";
  const limit = Math.min(Math.max(toInt(sp.get('limit'), 120), 1), 500);
  const offset = Math.max(toInt(sp.get('offset'), 0), 0);

  const totalRow = await db.prepare('SELECT COUNT(*) AS n FROM photos ' + whereSql).bind(...params).first();
  const total = totalRow && typeof totalRow.n === 'number' ? totalRow.n : 0;

  const bound = params.concat([limit, offset]);
  const rows = await db.prepare('SELECT * FROM photos ' + whereSql + ' ' + orderSql + ' LIMIT ? OFFSET ?').bind(...bound).all();
  return json({
    photos: (rows.results || []).map(mapPhoto),
    total: total,
    limit: limit,
    offset: offset,
    monthLabels: await getMonthLabels(db),
    pinnedMonths: await getPinnedMonths(db)
  });
}

async function handleUploadPhoto(request, env) {
  const db = env.DB;
  const token = await requireBotToken(db);
  const channelId = await getSetting(db, 'channel_id');
  if (!channelId) throw new HttpError(400, 'No private channel is connected. Finish setup first.');

  const contentType = request.headers.get('Content-Type') || '';
  if (contentType.indexOf('multipart/form-data') === -1) {
    throw new HttpError(400, 'Upload must be multipart/form-data.');
  }
  const declaredLength = toInt(request.headers.get('Content-Length'), 0);
  if (declaredLength > 220 * 1024 * 1024) throw new HttpError(413, 'Upload is too large. Send fewer photos at a time.');
  let form;
  try {
    form = await request.formData();
  } catch (e) {
    throw new HttpError(400, 'Could not read the uploaded form data.');
  }

  const files = [];
  const primary = form.getAll('files');
  for (let i = 0; i < primary.length; i++) if (typeof primary[i] !== 'string') files.push(primary[i]);
  const single = form.getAll('file');
  for (let i = 0; i < single.length; i++) if (typeof single[i] !== 'string') files.push(single[i]);
  if (!files.length) throw new HttpError(400, 'No files were received.');
  if (files.length > 50) throw new HttpError(400, 'Too many files at once. Upload up to 50 photos at a time.');

  let metaList = [];
  try {
    const metaRaw = form.get('meta');
    if (metaRaw) {
      const parsed = JSON.parse(String(metaRaw));
      if (Array.isArray(parsed)) metaList = parsed;
    }
  } catch (e) {
    metaList = [];
  }

  let albumId = null;
  const albumRaw = form.get('albumId');
  if (albumRaw != null && String(albumRaw) !== '' && String(albumRaw) !== 'null') {
    const candidate = toInt(albumRaw, -1);
    if (candidate >= 0) {
      const album = await db.prepare('SELECT id FROM albums WHERE id = ?').bind(candidate).first();
      if (album) albumId = candidate;
    }
  }

  const captionInput = form.get('caption') ? String(form.get('caption')).trim().slice(0, 1000) : '';
  const uploaded = [];
  const errors = [];

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const originalName = safeFilename(file.name || ('photo-' + Date.now() + '-' + i));
    const size = typeof file.size === 'number' ? file.size : 0;
    if (size <= 0) {
      errors.push({ filename: originalName, error: 'Empty file — skipped.' });
      continue;
    }
    if (size > MAX_UPLOAD_BYTES) {
      errors.push({
        filename: originalName,
        error: 'File is ' + (size / (1024 * 1024)).toFixed(1) + ' MB. The limit is 20 MB per file because the Telegram Bot API cannot serve back files above 20 MB.'
      });
      continue;
    }
    const meta = metaList[i] && typeof metaList[i] === 'object' ? metaList[i] : {};
    let width = toInt(meta.width, 0);
    let height = toInt(meta.height, 0);
    if (width <= 0 || width > 100000) width = null;
    if (height <= 0 || height > 100000) height = null;
    let takenDate = typeof meta.takenDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(meta.takenDate) && !isNaN(Date.parse(meta.takenDate)) ? meta.takenDate : null;
    if (!takenDate) takenDate = new Date().toISOString().slice(0, 10);

    const caption = (captionInput || originalName).slice(0, MAX_CAPTION_LEN);
    let sent;
    try {
      const fd = new FormData();
      fd.append('chat_id', channelId);
      fd.append('caption', caption);
      fd.append('disable_notification', 'true');
      // Sent as a document so Telegram keeps the original bytes (full resolution), not a recompressed photo.
      fd.append('document', file, originalName);
      const res = await fetch(TELEGRAM_API + '/bot' + token + '/sendDocument', { method: 'POST', body: fd });
      let data = null;
      try {
        data = await res.json();
      } catch (e2) {
        data = null;
      }
      if (!data) throw new TgError('Telegram returned an unreadable response (HTTP ' + res.status + ')', res.status);
      if (!data.ok) throw new TgError(data.description || 'Telegram API error', data.error_code || res.status);
      sent = data.result;
    } catch (err) {
      errors.push({ filename: originalName, error: err instanceof TgError ? friendlyTelegramError(err) : ('Upload failed: ' + (err && err.message ? err.message : 'unknown error')) });
      continue;
    }

    const doc = sent && sent.document ? sent.document : null;
    if (!doc || !doc.file_id) {
      errors.push({ filename: originalName, error: 'Telegram did not return a file id for this upload.' });
      continue;
    }
    const thumbId = doc.thumbnail && doc.thumbnail.file_id ? doc.thumbnail.file_id : null;
    const mimeType = file.type || doc.mime_type || '';
    const createdAt = nowIso();
    try {
      const ins = await db.prepare(
        'INSERT INTO photos (tg_file_id, tg_thumb_file_id, tg_message_id, filename, mime_type, size_bytes, width, height, album_id, tags_json, is_favorite, caption, taken_date, created_at) ' +
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', 0, ?, ?, ?)"
      ).bind(doc.file_id, thumbId, sent.message_id || null, originalName, mimeType, size, width, height, albumId, captionInput || null, takenDate, createdAt).run();
      const id = ins.meta && ins.meta.last_row_id ? ins.meta.last_row_id : null;
      const row = await db.prepare('SELECT * FROM photos WHERE id = ?').bind(id).first();
      if (row) uploaded.push(mapPhoto(row));
    } catch (dbErr) {
      errors.push({ filename: originalName, error: 'Stored in Telegram, but the D1 index row failed: ' + (dbErr && dbErr.message ? dbErr.message : 'database error') });
    }
  }

  const status = uploaded.length === 0 && errors.length > 0 ? 400 : 200;
  return json({ uploaded: uploaded, errors: errors }, { status: status });
}

async function handlePhotoFile(request, env, id) {
  const db = env.DB;
  const url = new URL(request.url);
  const thumbParam = url.searchParams.get('thumb');
  const wantThumb = thumbParam === '1' || thumbParam === '2';
  const wantDownload = url.searchParams.get('dl') === '1';
  const row = await db.prepare('SELECT * FROM photos WHERE id = ?').bind(id).first();
  if (!row) throw new HttpError(404, 'Photo not found');
  const token = await requireBotToken(db);

  // Try the Telegram thumbnail first (when asked), then fall back to the original document so a
  // missing/expired thumbnail file id never leaves the photo card blank.
  const candidates = [];
  const isSmallEnoughForSharpPreview = row.size_bytes && row.size_bytes <= 1572864;
  if (wantThumb && row.tg_thumb_file_id && !isSmallEnoughForSharpPreview) {
    candidates.push({ fileId: row.tg_thumb_file_id, thumb: true });
  }
  candidates.push({ fileId: row.tg_file_id, thumb: false });

  let lastError = null;
  for (let i = 0; i < candidates.length; i++) {
    const cand = candidates[i];
    let fileInfo;
    try {
      fileInfo = await tg(token, 'getFile', { file_id: cand.fileId }, true);
    } catch (err) {
      if (err instanceof TgError) {
        lastError = friendlyTelegramError(err);
        continue;
      }
      throw err;
    }
    if (!fileInfo || !fileInfo.file_path) {
      lastError = 'Telegram did not return a file path for this photo.';
      continue;
    }

    const upstream = await fetch(TELEGRAM_API + '/file/bot' + token + '/' + fileInfo.file_path);
    if (!upstream.ok || !upstream.body) {
      lastError = 'Could not download the file from Telegram (HTTP ' + upstream.status + ').';
      continue;
    }

    const headers = new Headers();
    headers.set('Content-Type', cand.thumb ? 'image/jpeg' : guessMime(fileInfo.file_path, row.mime_type));
    // A photo id's bytes never change, so thumbnails/originals are cacheable for a week: scrolling or
    // reloading the album then never re-hits the Telegram Bot API for photos already seen.
    headers.set('Cache-Control', 'private, max-age=3600, must-revalidate');
    headers.set('X-Content-Type-Options', 'nosniff');
    const len = upstream.headers.get('Content-Length');
    if (len) headers.set('Content-Length', len);
    const inlineMime = headers.get('Content-Type');
    if (wantDownload || SAFE_INLINE_MIME.indexOf(inlineMime) === -1) {
      const asciiName = String(row.filename).replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
      const encoded = encodeURIComponent(row.filename).replace(/['()*]/g, function (c) { return '%' + c.charCodeAt(0).toString(16).toUpperCase(); });
      headers.set('Content-Disposition', 'attachment; filename="' + asciiName + '"; filename*=UTF-8\'\'' + encoded);
    }
    return new Response(upstream.body, { status: 200, headers: headers });
  }

  return json({ error: lastError || 'Could not load this photo from Telegram.' }, { status: 502 });
}

async function handleUpdatePhoto(request, env, id) {
  const db = env.DB;
  const existing = await db.prepare('SELECT * FROM photos WHERE id = ?').bind(id).first();
  if (!existing) throw new HttpError(404, 'Photo not found');
  const body = await readJsonBody(request);
  const sets = [];
  const params = [];

  if (Object.prototype.hasOwnProperty.call(body, 'albumId')) {
    if (body.albumId == null || body.albumId === '' || body.albumId === 'none') {
      sets.push('album_id = NULL');
    } else {
      const albumId = toInt(body.albumId, -1);
      const album = albumId >= 0 ? await db.prepare('SELECT id FROM albums WHERE id = ?').bind(albumId).first() : null;
      if (!album) throw new HttpError(400, 'That album does not exist.');
      sets.push('album_id = ?');
      params.push(albumId);
    }
  }
  if (Object.prototype.hasOwnProperty.call(body, 'tags')) {
    sets.push('tags_json = ?');
    params.push(JSON.stringify(sanitizeTags(body.tags)));
  }
  if (Object.prototype.hasOwnProperty.call(body, 'caption')) {
    const caption = body.caption == null ? '' : String(body.caption).trim().slice(0, 1000);
    sets.push('caption = ?');
    params.push(caption || null);
  }
  if (Object.prototype.hasOwnProperty.call(body, 'isFavorite')) {
    sets.push('is_favorite = ?');
    params.push(body.isFavorite ? 1 : 0);
  }
  if (Object.prototype.hasOwnProperty.call(body, 'takenDate')) {
    const d = body.takenDate == null ? '' : String(body.takenDate);
    sets.push('taken_date = ?');
    params.push(/^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d)) ? d : null);
  }
  if (Object.prototype.hasOwnProperty.call(body, 'filename')) {
    const fn = safeFilename(body.filename);
    sets.push('filename = ?');
    params.push(fn);
  }
  if (!sets.length) throw new HttpError(400, 'Nothing to update.');
  params.push(id);
  await db.prepare('UPDATE photos SET ' + sets.join(', ') + ' WHERE id = ?').bind(...params).run();
  const row = await db.prepare('SELECT * FROM photos WHERE id = ?').bind(id).first();
  return json({ photo: mapPhoto(row) });
}

async function handleDeletePhoto(request, env, id) {
  const db = env.DB;
  const row = await db.prepare('SELECT * FROM photos WHERE id = ?').bind(id).first();
  if (!row) throw new HttpError(404, 'Photo not found');
  let telegramDeleted = false;
  if (row.tg_message_id) {
    const token = await getSetting(db, 'bot_token');
    const channelId = await getSetting(db, 'channel_id');
    if (token && channelId) {
      try {
        await tg(token, 'deleteMessage', { chat_id: channelId, message_id: row.tg_message_id });
        telegramDeleted = true;
      } catch (err) {
        const desc = String((err && err.message) || '').toLowerCase();
        if (desc.indexOf('not found') === -1 && desc.indexOf('message to delete not found') === -1) {
          throw new HttpError(502, 'Telegram refused to delete this photo from the channel (messages older than 48 hours cannot be deleted by bots). The photo was kept in your album.');
        }
        telegramDeleted = true;
      }
    }
  }
  await db.prepare('DELETE FROM photos WHERE id = ?').bind(id).run();
  return json({ ok: true, telegramDeleted: telegramDeleted });
}

async function handleExport(request, env) {
  const db = env.DB;
  const albumsRes = await db.prepare('SELECT * FROM albums ORDER BY id ASC').all();
  const photosRes = await db.prepare('SELECT * FROM photos ORDER BY id ASC').all();
  const albums = (albumsRes.results || []).map(function (a) {
    return { id: a.id, name: a.name, nameFa: a.name_fa || '', icon: a.icon, color: a.color, createdAt: a.created_at };
  });
  const photos = (photosRes.results || []).map(function (p) {
    return {
      id: p.id,
      tgFileId: p.tg_file_id,
      tgThumbFileId: p.tg_thumb_file_id || null,
      tgMessageId: p.tg_message_id || null,
      filename: p.filename,
      mimeType: p.mime_type || '',
      sizeBytes: p.size_bytes || 0,
      width: p.width || null,
      height: p.height || null,
      albumId: p.album_id == null ? null : p.album_id,
      tags: parseTags(p.tags_json),
      isFavorite: !!p.is_favorite,
      caption: p.caption || '',
      takenDate: p.taken_date || null,
      createdAt: p.created_at
    };
  });
  return json({
    app: 'mori-album',
    version: 1,
    exportedAt: nowIso(),
    note: 'Index backup only. Photos stay in your private Telegram channel; this file contains Telegram file references, not the images.',
    albums: albums,
    photos: photos,
    monthLabels: await getMonthLabels(db),
    pinnedMonths: await getPinnedMonths(db),
    pinnedAlbums: await getPinnedAlbums(db)
  });
}

async function handleImport(request, env) {
  const db = env.DB;
  let body;
  try {
    body = await request.json();
  } catch (e) {
    throw new HttpError(400, 'The file is not valid JSON.');
  }
  if (!body || typeof body !== 'object') throw new HttpError(400, 'The backup file is empty or invalid.');
  const albumsIn = Array.isArray(body.albums) ? body.albums : [];
  const photosIn = Array.isArray(body.photos) ? body.photos : [];
  if (albumsIn.length > 2000) throw new HttpError(400, 'Too many albums in the backup.');
  if (photosIn.length > 100000) throw new HttpError(400, 'Too many photos in the backup.');

  const existingAlbums = await db.prepare('SELECT id FROM albums').all();
  const albumIds = {};
  const ex = existingAlbums.results || [];
  for (let i = 0; i < ex.length; i++) albumIds[ex[i].id] = true;

  let albumsImported = 0;
  for (let i = 0; i < albumsIn.length; i++) {
    const a = albumsIn[i] || {};
    const clean = cleanAlbumPayload(a);
    if (!clean.name) continue;
    const id = toInt(a.id, -1);
    const createdAt = a.createdAt || nowIso();
    if (id >= 0) {
      await db.prepare(
        'INSERT INTO albums (id, name, name_fa, icon, color, created_at) VALUES (?, ?, ?, ?, ?, ?) ' +
        'ON CONFLICT(id) DO UPDATE SET name = excluded.name, name_fa = excluded.name_fa, icon = excluded.icon, color = excluded.color'
      ).bind(id, clean.name, clean.nameFa || null, clean.icon, clean.color, createdAt).run();
      albumIds[id] = true;
    } else {
      const res = await db.prepare('INSERT INTO albums (name, name_fa, icon, color, created_at) VALUES (?, ?, ?, ?, ?)')
        .bind(clean.name, clean.nameFa || null, clean.icon, clean.color, createdAt).run();
      if (res.meta && res.meta.last_row_id) albumIds[res.meta.last_row_id] = true;
    }
    albumsImported++;
  }

  let photosImported = 0;
  let skipped = 0;
  for (let i = 0; i < photosIn.length; i++) {
    const p = photosIn[i] || {};
    const fileId = p.tgFileId || p.tg_file_id;
    const filename = safeFilename(p.filename || 'photo');
    if (!fileId || typeof fileId !== 'string') {
      skipped++;
      continue;
    }
    let albumId = p.albumId == null ? p.album_id : p.albumId;
    albumId = albumId == null ? null : toInt(albumId, -1);
    if (albumId != null && albumId >= 0 && !albumIds[albumId]) albumId = null;
    if (albumId != null && albumId < 0) albumId = null;
    const id = toInt(p.id, -1);
    const values = [
      fileId,
      p.tgThumbFileId || p.tg_thumb_file_id || null,
      p.tgMessageId || p.tg_message_id || null,
      filename,
      p.mimeType || p.mime_type || '',
      toInt(p.sizeBytes != null ? p.sizeBytes : p.size_bytes, 0),
      p.width == null ? null : toInt(p.width, 0) || null,
      p.height == null ? null : toInt(p.height, 0) || null,
      albumId,
      JSON.stringify(sanitizeTags(p.tags || [])),
      p.isFavorite || p.is_favorite ? 1 : 0,
      p.caption ? String(p.caption).slice(0, 1000) : null,
      p.takenDate || p.taken_date || null,
      p.createdAt || p.created_at || nowIso()
    ];
    const upd = 'tg_file_id = excluded.tg_file_id, tg_thumb_file_id = excluded.tg_thumb_file_id, tg_message_id = excluded.tg_message_id, ' +
      'filename = excluded.filename, mime_type = excluded.mime_type, size_bytes = excluded.size_bytes, width = excluded.width, height = excluded.height, ' +
      'album_id = excluded.album_id, tags_json = excluded.tags_json, is_favorite = excluded.is_favorite, caption = excluded.caption, ' +
      'taken_date = excluded.taken_date, created_at = excluded.created_at';
    if (id >= 0) {
      await db.prepare(
        'INSERT INTO photos (id, tg_file_id, tg_thumb_file_id, tg_message_id, filename, mime_type, size_bytes, width, height, album_id, tags_json, is_favorite, caption, taken_date, created_at) ' +
        'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET ' + upd
      ).bind(...[id].concat(values)).run();
    } else {
      await db.prepare(
        'INSERT INTO photos (tg_file_id, tg_thumb_file_id, tg_message_id, filename, mime_type, size_bytes, width, height, album_id, tags_json, is_favorite, caption, taken_date, created_at) ' +
        'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      ).bind(...values).run();
    }
    photosImported++;
  }
  await handleImportMonthMeta(db, body);
  if (Array.isArray(body.pinnedAlbums)) {
    const valid = parsePinnedAlbums(JSON.stringify(body.pinnedAlbums)).filter(function (id) { return albumIds[id]; });
    if (valid.length) await savePinnedAlbums(db, valid);
  }
  return json({ ok: true, albumsImported: albumsImported, photosImported: photosImported, skipped: skipped });
}

async function handleImportMonthMeta(db, body) {
  if (body && body.monthLabels && typeof body.monthLabels === 'object' && !Array.isArray(body.monthLabels)) {
    const existing = await getMonthLabels(db);
    const incoming = parseMonthLabels(JSON.stringify(body.monthLabels));
    const keys = Object.keys(incoming);
    for (let i = 0; i < keys.length; i++) existing[keys[i]] = incoming[keys[i]];
    if (Object.keys(existing).length) await setSetting(db, 'month_labels', JSON.stringify(existing));
  }
  if (body && Array.isArray(body.pinnedMonths)) {
    const existing = await getPinnedMonths(db);
    const incoming = parsePinnedMonths(JSON.stringify(body.pinnedMonths));
    for (let i = 0; i < incoming.length; i++) {
      if (existing.indexOf(incoming[i]) === -1) existing.push(incoming[i]);
    }
    existing.sort();
    existing.reverse();
    if (existing.length) await setSetting(db, 'pinned_months', JSON.stringify(existing.slice(0, MONTH_PINNED_LIMIT)));
  }
}

async function handleTestConnection(request, env) {
  const db = env.DB;
  const webhook = await ensureWebhook(request, db);
  const token = await requireBotToken(db);
  const channelId = await getSetting(db, 'channel_id');
  let me;
  try {
    me = await tg(token, 'getMe');
  } catch (err) {
    if (err instanceof TgError) throw new HttpError(400, friendlyTelegramError(err));
    throw err;
  }
  let channelTitle = '';
  if (channelId) {
    try {
      const info = await verifyChannelAccess(token, channelId);
      channelTitle = info.title;
      await setSetting(db, 'channel_title', channelTitle);
    } catch (err) {
      if (err instanceof TgError) throw new HttpError(400, friendlyTelegramError(err));
      throw err;
    }
  }
  return json({
    ok: true,
    botUsername: me.username,
    botName: me.first_name || me.username,
    channelId: channelId || '',
    channelTitle: channelTitle,
    webhook: webhook
  });
}

async function handleChangePassword(request, env) {
  const db = env.DB;
  const body = await readJsonBody(request);
  const current = typeof body.currentPassword === 'string' ? body.currentPassword : '';
  const next = typeof body.newPassword === 'string' ? body.newPassword : '';
  if (next.length < 8) throw new HttpError(400, 'The new password needs at least 8 characters.');
  const saltHex = await getSetting(db, 'password_salt');
  const hashHex = await getSetting(db, 'password_hash');
  if (!saltHex || !hashHex) throw new HttpError(500, 'Password is not configured.');
  const computed = await pbkdf2Hash(current, hexToBytes(saltHex), PBKDF2_ITERATIONS);
  if (!timingSafeEqualStr(computed, hashHex)) throw new HttpError(400, 'The current password is wrong.');
  const newSalt = randomHex(16);
  const newHash = await pbkdf2Hash(next, hexToBytes(newSalt), PBKDF2_ITERATIONS);
  await setSetting(db, 'password_salt', newSalt);
  await setSetting(db, 'password_hash', newHash);
  // Rotate the session secret so every other browser is signed out, then sign this one back in.
  await setSetting(db, 'session_secret', randomHex(32));
  const cookie = await buildSessionCookie(db, isHttps(request));
  return json({ ok: true }, { headers: { 'Set-Cookie': cookie } });
}


// ---------------------------------------------------------------------------
// Telegram channel sync: photos posted directly in the private channel
// (single or album group) enter the gallery; the group caption names the album.
// ---------------------------------------------------------------------------

async function ensureWebhook(request, db) {
  try {
    const token = await getSetting(db, 'bot_token');
    if (!token) return { ok: false, error: 'No Telegram bot token is saved yet.' };
    let secret = await getSetting(db, 'webhook_secret');
    if (!secret) {
      secret = randomHex(24);
      await setSetting(db, 'webhook_secret', secret);
    }
    const origin = new URL(request.url).origin;
    const url = origin + '/api/telegram/webhook';
    await tg(token, 'setWebhook', {
      url: url,
      secret_token: secret,
      allowed_updates: ['channel_post', 'edited_channel_post'],
      drop_pending_updates: false
    });
    return { ok: true, url: url };
  } catch (e) {
    // Non-fatal: site upload still works; the caller gets the exact reason back.
    const message = (e && (e.description || e.message)) ? (e.description || e.message) : String(e);
    return { ok: false, error: String(message) };
  }
}

async function findOrCreateAlbumByName(db, name) {
  const clean = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (!clean) return null;
  const existing = await db.prepare(
    'SELECT id FROM albums WHERE lower(name) = lower(?) OR lower(name_fa) = lower(?) LIMIT 1'
  ).bind(clean, clean).first();
  if (existing) return existing.id;
  const ins = await db.prepare(
    'INSERT INTO albums (name, name_fa, icon, color, created_at) VALUES (?, ?, ?, ?, ?)'
  ).bind(clean, clean, '📁', '#0ea5e9', nowIso()).run();
  return ins.meta && ins.meta.last_row_id ? ins.meta.last_row_id : null;
}

// Telegram sends an album post as a media group: one message per photo, and the caption often
// arrives only on one of them (usually the first, but the order is not guaranteed). Every message
// of the group is linked by media_group_id; the album named by the caption is backfilled onto all
// of them. Rows from older versions stored a '__group__:<id>' placeholder caption instead — both
// are honoured so existing groups keep working.
const LEGACY_GROUP_PREFIX = '__group__:';

function legacyGroupCaption(groupId) {
  return LEGACY_GROUP_PREFIX + groupId;
}

async function findGroupAlbumId(db, groupId) {
  const row = await db.prepare(
    'SELECT album_id FROM photos WHERE album_id IS NOT NULL AND (media_group_id = ? OR caption = ?) LIMIT 1'
  ).bind(groupId, legacyGroupCaption(groupId)).first();
  return row && row.album_id != null ? row.album_id : null;
}

async function backfillGroupAlbum(db, groupId, albumId) {
  const legacy = legacyGroupCaption(groupId);
  await db.prepare(
    'UPDATE photos SET album_id = ? WHERE (media_group_id = ? OR caption = ?) AND (album_id IS NULL OR album_id != ?)'
  ).bind(albumId, groupId, legacy, albumId).run();
  // Fold the old placeholder captions into media_group_id so nothing keeps the '__group__:' marker.
  await db.prepare(
    'UPDATE photos SET media_group_id = ?, caption = NULL WHERE caption = ?'
  ).bind(groupId, legacy).run();
}

async function handleTelegramWebhook(request, env) {
  const db = env.DB;
  await ensureSchema(db);
  const secret = await getSetting(db, 'webhook_secret');
  const given = request.headers.get('X-Telegram-Bot-Api-Secret-Token') || '';
  if (!secret || !timingSafeEqualStr(secret, given)) {
    return json({ error: 'Forbidden' }, { status: 403 });
  }
  let update = null;
  try { update = await request.json(); } catch (e) { update = null; }
  const post = update && (update.channel_post || update.edited_channel_post);
  if (!post || !post.chat) return json({ ok: true });
  const channelId = await getSetting(db, 'channel_id');
  if (!channelId || String(post.chat.id) !== String(channelId)) return json({ ok: true });

  // Extract file info from photo (largest size) or image document.
  let fileId = null, thumbId = null, filename = null, mime = '', size = 0, width = null, height = null;
  if (Array.isArray(post.photo) && post.photo.length) {
    const best = post.photo[post.photo.length - 1];
    fileId = best.file_id;
    // Pick a crisp ~800px preview instead of post.photo[0] (tiny 90px micro-thumbnail).
    const sortedThumbs = post.photo.slice().sort(function (a, b) {
      return Math.max(a.width || 0, a.height || 0) - Math.max(b.width || 0, b.height || 0);
    });
    const preferredThumb = sortedThumbs.find(function (p) {
      return Math.max(p.width || 0, p.height || 0) >= 600;
    }) || sortedThumbs[sortedThumbs.length - 1];
    thumbId = preferredThumb ? preferredThumb.file_id : post.photo[0].file_id;
    filename = 'telegram-' + post.message_id + '.jpg';
    mime = 'image/jpeg';
    size = best.file_size || 0;
    width = best.width || null;
    height = best.height || null;
  } else if (post.document && /^image\//i.test(post.document.mime_type || '')) {
    fileId = post.document.file_id;
    thumbId = post.document.thumbnail ? post.document.thumbnail.file_id : null;
    filename = safeFilename(post.document.file_name || ('telegram-' + post.message_id));
    mime = post.document.mime_type || '';
    size = post.document.file_size || 0;
  }
  if (!fileId) return json({ ok: true });
  if (size > MAX_UPLOAD_BYTES) return json({ ok: true });

  const caption = String(post.caption || '').replace(/\s+/g, ' ').trim();
  const albumName = caption ? caption.replace(/^#+/, '').trim().slice(0, 60) : '';
  const groupId = post.media_group_id ? String(post.media_group_id) : null;

  // Already indexed? (site uploads land here too) — just apply album/caption.
  const existing = await db.prepare('SELECT id, album_id FROM photos WHERE tg_message_id = ?').bind(post.message_id).first();
  if (existing) {
    if (groupId) {
      // Link the row to its media group so the rest of the group finds it.
      await db.prepare('UPDATE photos SET media_group_id = ? WHERE id = ?').bind(groupId, existing.id).run();
    }
    if (albumName) {
      const albumId = await findOrCreateAlbumByName(db, albumName);
      if (albumId) {
        await db.prepare('UPDATE photos SET album_id = ?, caption = ? WHERE id = ?')
          .bind(albumId, caption.slice(0, 1000), existing.id).run();
        if (groupId) await backfillGroupAlbum(db, groupId, albumId);
      }
    } else if (groupId) {
      const siblingAlbumId = await findGroupAlbumId(db, groupId);
      if (siblingAlbumId != null && siblingAlbumId !== existing.album_id) {
        await db.prepare('UPDATE photos SET album_id = ? WHERE id = ?').bind(siblingAlbumId, existing.id).run();
      }
    }
    return json({ ok: true });
  }

  let albumId = null;
  if (albumName) {
    albumId = await findOrCreateAlbumByName(db, albumName);
  } else if (groupId) {
    // The caption may arrive on another message of the same album group (before or after this one).
    albumId = await findGroupAlbumId(db, groupId);
  }
  const takenDate = post.date ? new Date(post.date * 1000).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10);
  const storedCaption = caption ? caption.slice(0, 1000) : null;
  await db.prepare(
    'INSERT INTO photos (tg_file_id, tg_thumb_file_id, tg_message_id, filename, mime_type, size_bytes, width, height, album_id, tags_json, is_favorite, caption, taken_date, created_at, media_group_id) ' +
    "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', 0, ?, ?, ?, ?)"
  ).bind(fileId, thumbId, post.message_id, filename, mime, size, width, height, albumId, storedCaption, takenDate, nowIso(), groupId).run();
  if (groupId && albumId != null) {
    await backfillGroupAlbum(db, groupId, albumId);
  }
  return json({ ok: true });
}

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------

async function routeApi(request, env) {
  const url = new URL(request.url);
  let path = url.pathname;
  if (path.length > 1 && path.charAt(path.length - 1) === '/') path = path.slice(0, -1);
  const method = request.method.toUpperCase();

  // --- public ---
  if (path === '/api/status' && method === 'GET') return handleStatus(request, env);
  if (path === '/api/auth/login' && method === 'POST') return handleLogin(request, env);
  if (path === '/api/auth/logout' && method === 'POST') return handleLogout(request);
  if (path === '/api/telegram/webhook' && method === 'POST') return handleTelegramWebhook(request, env);

  // --- setup wizard (auto-locks once setup_complete = '1') ---
  if (path === '/api/setup/bot' && method === 'POST') return handleSetupBot(request, env);
  if (path === '/api/setup/channel/detect' && method === 'POST') return handleSetupDetect(request, env);
  if (path === '/api/setup/channel' && method === 'POST') return handleSetupChannel(request, env);
  if (path === '/api/setup/password' && method === 'POST') return handleSetupPassword(request, env);

  // --- everything below requires the owner session cookie ---
  if (path.indexOf('/api/') === 0) {
    await requireAuth(request, env);
  }

  if (path === '/api/albums' && method === 'GET') return handleListAlbums(request, env);
  if (path === '/api/albums' && method === 'POST') return handleCreateAlbum(request, env);
  let m = path.match(/^\/api\/albums\/(\d+)$/);
  if (m && method === 'PATCH') return handleUpdateAlbum(request, env, toInt(m[1], -1));
  if (m && method === 'DELETE') return handleDeleteAlbum(request, env, toInt(m[1], -1));

  if (path === '/api/photos' && method === 'GET') return handleListPhotos(request, env);
  if (path === '/api/photos/upload' && method === 'POST') return handleUploadPhoto(request, env);
  m = path.match(/^\/api\/photos\/(\d+)\/file$/);
  if (m && method === 'GET') return handlePhotoFile(request, env, toInt(m[1], -1));
  m = path.match(/^\/api\/photos\/(\d+)$/);
  if (m && method === 'PATCH') return handleUpdatePhoto(request, env, toInt(m[1], -1));
  if (m && method === 'DELETE') return handleDeletePhoto(request, env, toInt(m[1], -1));

  if (path === '/api/export' && method === 'GET') return handleExport(request, env);
  if (path === '/api/import' && method === 'POST') return handleImport(request, env);
  if (path === '/api/month-meta' && method === 'GET') return handleGetMonthMeta(request, env);
  if (path === '/api/month-label' && method === 'POST') return handleSetMonthLabel(request, env);
  if (path === '/api/month-pin' && method === 'POST') return handleSetMonthPin(request, env);
  if (path === '/api/album-pin' && method === 'POST') return handleSetAlbumPin(request, env);
  if (path === '/api/settings/test' && method === 'POST') return handleTestConnection(request, env);
  if (path === '/api/settings/password' && method === 'POST') return handleChangePassword(request, env);

  return json({ error: 'Not found' }, { status: 404 });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.indexOf('/api/') === 0) {
      try {
        if (!env.DB) {
          return json({ error: 'The D1 database binding "DB" is missing. Check wrangler.toml [[d1_databases]].' }, { status: 500 });
        }
        const res = await routeApi(request, env);
        res.headers.set('X-Content-Type-Options', 'nosniff');
        res.headers.set('Referrer-Policy', 'no-referrer');
        res.headers.set('X-Frame-Options', 'DENY');
        return res;
      } catch (err) {
        if (err instanceof HttpError) {
          return json({ error: err.message }, { status: err.status });
        }
        if (err instanceof TgError) {
          return json({ error: friendlyTelegramError(err) }, { status: 400 });
        }
        const message = err && err.message ? err.message : 'Unexpected server error';
        return json({ error: 'Unexpected server error: ' + message }, { status: 500 });
      }
    }
    // Static assets normally never reach the Worker (assets are served first).
    // If they do (for example in `wrangler dev` edge cases), hand the request to the ASSETS binding.
    if (env.ASSETS && typeof env.ASSETS.fetch === 'function') {
      return env.ASSETS.fetch(request);
    }
    return new Response('Not found', { status: 404 });
  }
};
