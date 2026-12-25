// Authentication building blocks: password hashing, one-time codes, TOTP 2FA, sessions, rate limits, logs.
const crypto = require('crypto');
const { redis, pipeline, getJson, setJson } = require('./db');

const AUTH_KEY = 'showcase:auth';
const SECRET_KEY = 'showcase:secret';
const SECLOG_KEY = 'showcase:seclog';
// Sessions last until manual sign-out. Changing the ID or password, or "Sign out all devices", still revokes them.
const SESSION_MS = 100 * 365 * 24 * 60 * 60 * 1000;
const SECLOG_TTL = 2 * 24 * 60 * 60; // security history is deleted after 2 days

/* ---------- Secrets and small helpers ---------- */
let cachedSecret = '';
async function getSecret() {
  if (cachedSecret) return cachedSecret;
  const env = process.env.ADMIN_SECRET || process.env.ADMIN_PASSWORD;
  if (env) return (cachedSecret = env);
  let s = await redis(['GET', SECRET_KEY]);
  if (!s) { await redis(['SET', SECRET_KEY, crypto.randomBytes(32).toString('base64url'), 'NX']); s = await redis(['GET', SECRET_KEY]); }
  return (cachedSecret = s);
}
const hmac = async (data) => crypto.createHmac('sha256', await getSecret()).update(data).digest('base64url');
const sha = (v) => crypto.createHash('sha256').update(String(v)).digest('hex');
const rand = (n = 24) => crypto.randomBytes(n).toString('base64url');
function safeEqual(a, b) {
  const h = (v) => crypto.createHash('sha256').update(String(v)).digest();
  return crypto.timingSafeEqual(h(a), h(b));
}
const clientIp = (req) => String(req.headers['x-real-ip'] || (req.headers['x-forwarded-for'] || '').split(',')[0] || 'unknown').trim();
const maskIp = (ip) => ip.includes(':') ? ip.split(':').slice(0, 3).join(':') + ':…' : ip.replace(/\.\d+$/, '.x');
const maskEmail = (e) => { const [u, d] = String(e).split('@'); return u ? `${u.slice(0, 2)}${'•'.repeat(Math.max(1, u.length - 2))}@${d}` : ''; };

/* ---------- Passwords (scrypt, built into Node) ---------- */
const scrypt = (pw, salt) => new Promise((ok, bad) => crypto.scrypt(pw, salt, 64, { N: 16384, r: 8, p: 1 }, (e, k) => (e ? bad(e) : ok(k))));
async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  return `s1$${salt.toString('base64url')}$${(await scrypt(pw, salt)).toString('base64url')}`;
}
async function verifyPassword(pw, stored) {
  const [v, salt, hash] = String(stored || '').split('$');
  if (v !== 's1' || !salt || !hash) return false;
  const a = await scrypt(pw, Buffer.from(salt, 'base64url')), b = Buffer.from(hash, 'base64url');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/* ---------- Stored admin record ---------- */
const getAuth = () => getJson(AUTH_KEY, null);
const saveAuth = (a) => setJson(AUTH_KEY, a);
const adminEmail = (a) => (a && a.email) || process.env.ADMIN_EMAIL || '';

// The first sign-in uses ADMIN_ID / ADMIN_PASSWORD from the environment, then moves them into the database.
async function checkCredentials(id, password) {
  const auth = await getAuth();
  if (auth) {
    const idOk = safeEqual(id, auth.id);
    const pwOk = await verifyPassword(String(password || ''), auth.pw);
    return { ok: idOk && pwOk, auth };
  }
  const eid = process.env.ADMIN_ID, epw = process.env.ADMIN_PASSWORD;
  if (!eid || !epw) return { ok: false, auth: null, missingEnv: true };
  const ok = safeEqual(id, eid) && safeEqual(password || '', epw);
  if (!ok) return { ok: false, auth: null };
  const fresh = { id: eid, pw: await hashPassword(epw), email: process.env.ADMIN_EMAIL || '', sv: 1, totp: null, backup: [], createdAt: Date.now() };
  await redis(['SET', AUTH_KEY, JSON.stringify(fresh), 'NX']);
  return { ok: true, auth: (await getAuth()) || fresh };
}

/* ---------- Sessions (signed token carrying a session version) ---------- */
async function makeToken(sv) {
  const exp = String(Date.now() + SESSION_MS), body = `${exp}.${sv}`;
  return `${body}.${await hmac(body)}`;
}
// Database errors are thrown, not reported as "signed out", so a brief outage never ends a session.
async function isAdmin(req) {
  const [exp, sv, sig] = (req.headers.authorization || '').replace(/^Bearer /, '').split('.');
  if (!exp || !sv || !sig) return false;
  const want = await hmac(`${exp}.${sv}`);
  const a = Buffer.from(sig), b = Buffer.from(want);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b) || Number(exp) <= Date.now()) return false;
  const auth = await getAuth();
  return !!auth && String(auth.sv) === sv;
}

/* ---------- One-time codes ("challenges") ---------- */
const newCode = () => String(crypto.randomInt(0, 1000000)).padStart(6, '0');
async function createChallenge(purpose, data, stage = 'otp') {
  const id = rand(24), code = newCode();
  const ch = { purpose, stage, data: data || {}, codeHash: sha(id + code), exp: Date.now() + 10 * 60 * 1000, tries: 0, sentAt: Date.now() };
  await redis(['SET', `showcase:ch:${id}`, JSON.stringify(ch), 'EX', 600]);
  return { id, code, ch };
}
const getChallenge = (id) => (/^[\w-]{20,40}$/.test(String(id)) ? getJson(`showcase:ch:${id}`, null) : null);
const saveChallenge = (id, ch) => redis(['SET', `showcase:ch:${id}`, JSON.stringify(ch), 'EX', 600]);
const dropChallenge = (id) => redis(['DEL', `showcase:ch:${id}`]);
// Counts a try; returns true only for the right code. Five wrong tries burn the challenge.
async function checkEmailCode(id, ch, code) {
  ch.tries += 1;
  if (Date.now() > ch.exp || ch.tries > 5) { await dropChallenge(id); return false; }
  const ok = safeEqual(sha(id + String(code || '').trim()), ch.codeHash);
  if (!ok) await saveChallenge(id, ch);
  return ok;
}

/* ---------- Authenticator app (TOTP, RFC 6238) ---------- */
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const b32encode = (buf) => { let bits = '', out = ''; for (const b of buf) bits += b.toString(2).padStart(8, '0'); for (let i = 0; i < bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5).padEnd(5, '0'), 2)]; return out; };
const b32decode = (s) => { let bits = ''; for (const c of s) bits += B32.indexOf(c).toString(2).padStart(5, '0'); const out = []; for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2)); return Buffer.from(out); };
const hotp = (secret, step) => {
  const c = Buffer.alloc(8); c.writeBigUInt64BE(BigInt(step));
  const h = crypto.createHmac('sha1', b32decode(secret)).update(c).digest();
  const o = h[19] & 15;
  return String(((h[o] & 127) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1000000).padStart(6, '0');
};
const newTotpSecret = () => b32encode(crypto.randomBytes(20));
// Returns the matching time step (so a code can't be used twice) or 0.
function matchTotp(secret, code, after = 0) {
  const now = Math.floor(Date.now() / 30000), c = String(code || '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(c)) return 0;
  for (const s of [now, now - 1, now + 1]) if (s > after && safeEqual(hotp(secret, s), c)) return s;
  return 0;
}
async function sealSecret(s) {
  const key = crypto.createHash('sha256').update('totp:' + await getSecret()).digest(), iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv), ct = Buffer.concat([c.update(s, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), ct].map((b) => b.toString('base64url')).join('.');
}
async function openSecret(sealed) {
  const [iv, tag, ct] = String(sealed).split('.').map((p) => Buffer.from(p, 'base64url'));
  const key = crypto.createHash('sha256').update('totp:' + await getSecret()).digest();
  const d = crypto.createDecipheriv('aes-256-gcm', key, iv); d.setAuthTag(tag);
  return Buffer.concat([d.update(ct), d.final()]).toString('utf8');
}
const newBackupCodes = () => Array.from({ length: 8 }, () => { const h = crypto.randomBytes(5).toString('hex'); return `${h.slice(0, 5)}-${h.slice(5)}`; });

// Verifies an authenticator code or a one-time backup code. Mutates and saves `auth` on success.
async function checkSecondFactor(auth, code) {
  const c = String(code || '').trim().toLowerCase();
  if (/^[0-9a-f]{5}-[0-9a-f]{5}$/.test(c)) {
    const h = sha(c), i = (auth.backup || []).indexOf(h);
    if (i < 0) return false;
    auth.backup.splice(i, 1); await saveAuth(auth); return true;
  }
  if (!auth.totp || !auth.totp.on) return false;
  const step = matchTotp(await openSecret(auth.totp.enc), c, auth.totp.last || 0);
  if (!step) return false;
  auth.totp.last = step; await saveAuth(auth); return true;
}

/* ---------- Rate limits and logs ---------- */
async function hits(scope, id, windowSec) {
  const key = `showcase:rl:${scope}:${sha(id).slice(0, 24)}`;
  const [n] = await pipeline([['INCR', key], ['EXPIRE', key, windowSec, 'NX']]);
  return Number(n);
}
const peek = async (scope, id) => Number(await redis(['GET', `showcase:rl:${scope}:${sha(id).slice(0, 24)}`]) || 0);
const clearHits = (scope, id) => redis(['DEL', `showcase:rl:${scope}:${sha(id).slice(0, 24)}`]);

async function logSecurity(req, type, ok, note = '') {
  const e = { t: Date.now(), type, ok, ip: maskIp(clientIp(req)), ua: String(req.headers['user-agent'] || '').slice(0, 120), note };
  await pipeline([['LPUSH', SECLOG_KEY, JSON.stringify(e)], ['LTRIM', SECLOG_KEY, 0, 199], ['EXPIRE', SECLOG_KEY, SECLOG_TTL]]).then(pruneSecurityLog).catch(() => {});
}
// Removes entries older than 2 days and returns the rest (newest first).
async function pruneSecurityLog() {
  const all = (await redis(['LRANGE', SECLOG_KEY, 0, 199])).map((x) => { try { return JSON.parse(x); } catch { return null; } });
  const cutoff = Date.now() - SECLOG_TTL * 1000;
  const fresh = all.filter((e) => e && e.t > cutoff);
  // Trimmed from the old end, so an entry added at the same moment is never lost.
  if (fresh.length < all.length) await redis(['LTRIM', SECLOG_KEY, 0, -(all.length - fresh.length) - 1]);
  return fresh;
}
const readSecurityLog = async () => (await pruneSecurityLog()).slice(0, 100);

module.exports = {
  getSecret, hmac, sha, rand, safeEqual, clientIp, maskIp, maskEmail,
  hashPassword, verifyPassword, getAuth, saveAuth, adminEmail, checkCredentials,
  makeToken, isAdmin, createChallenge, getChallenge, saveChallenge, dropChallenge, checkEmailCode,
  newTotpSecret, sealSecret, openSecret, matchTotp, newBackupCodes, checkSecondFactor,
  hits, peek, clearHits, logSecurity, readSecurityLog, pruneSecurityLog,
};
