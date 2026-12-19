// Minimal Upstash Redis REST client (no dependencies).
const URL_ = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;

const headers = () => ({ Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' });

async function redis(cmd) {
  if (!URL_ || !TOKEN) throw new Error('NO_DB');
  const r = await fetch(URL_, { method: 'POST', headers: headers(), body: JSON.stringify(cmd) });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}

// Several commands in one round trip.
async function pipeline(cmds) {
  if (!URL_ || !TOKEN) throw new Error('NO_DB');
  if (!cmds.length) return [];
  const r = await fetch(`${URL_}/pipeline`, { method: 'POST', headers: headers(), body: JSON.stringify(cmds) });
  const j = await r.json();
  if (!Array.isArray(j)) throw new Error((j && j.error) || 'DB error');
  return j.map((x) => { if (x.error) throw new Error(x.error); return x.result; });
}

const parse = (raw, fallback) => { try { return raw ? JSON.parse(raw) : fallback; } catch { return fallback; } };
const getJson = async (key, fallback) => parse(await redis(['GET', key]), fallback);
const setJson = (key, value) => redis(['SET', key, JSON.stringify(value)]);

module.exports = { redis, pipeline, parse, getJson, setJson };
