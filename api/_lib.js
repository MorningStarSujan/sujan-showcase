const crypto = require('crypto');

const DB_URL = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const DB_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const KEY = 'showcase:projects';

async function redis(cmd) {
  if (!DB_URL || !DB_TOKEN) throw new Error('NO_DB');
  const r = await fetch(DB_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${DB_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmd),
  });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}

async function getProjects() {
  const raw = await redis(['GET', KEY]);
  try { return raw ? JSON.parse(raw) : []; } catch { return []; }
}
const saveProjects = (list) => redis(['SET', KEY, JSON.stringify(list)]);

const secret = () => process.env.ADMIN_SECRET || process.env.ADMIN_PASSWORD || '';
const sign = (p) => crypto.createHmac('sha256', secret()).update(p).digest('base64url');

function makeToken() {
  const exp = String(Date.now() + 12 * 60 * 60 * 1000); // 12 hours
  return `${exp}.${sign(exp)}`;
}

function isAdmin(req) {
  const token = (req.headers.authorization || '').replace(/^Bearer /, '');
  const [exp, sig] = token.split('.');
  if (!exp || !sig || !secret()) return false;
  const a = Buffer.from(sig), b = Buffer.from(sign(exp));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  return Number(exp) > Date.now();
}

function safeEqual(a, b) {
  const h = (v) => crypto.createHash('sha256').update(String(v)).digest();
  return crypto.timingSafeEqual(h(a), h(b));
}

module.exports = { getProjects, saveProjects, makeToken, isAdmin, safeEqual };
