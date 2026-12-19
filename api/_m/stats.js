// Anonymous, consent-based visit statistics stored as daily counters.
const { pipeline, redis, parse } = require('./db');
const { sha, getSecret } = require('./auth');

const day = (d = new Date()) => d.toISOString().slice(0, 10);
const TTL = 60 * 60 * 24 * 400;
const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|monitor/i;

function deviceOf(ua) {
  if (/ipad|tablet/i.test(ua)) return 'tablet';
  if (/mobi|android|iphone/i.test(ua)) return 'mobile';
  return 'desktop';
}
const clean = (s, n = 40) => String(s || '').replace(/[^\p{L}\p{N} .'()-]/gu, '').trim().slice(0, n);
const decode = (s) => { try { return decodeURIComponent(s || ''); } catch { return s || ''; } };

function geoOf(req) {
  const h = req.headers;
  return {
    country: clean(h['x-vercel-ip-country'], 2).toUpperCase() || 'ZZ',
    region: clean(decode(h['x-vercel-ip-country-region']), 20),
    city: clean(decode(h['x-vercel-ip-city']), 40),
  };
}

// Counts one consented visit. No IP address is stored; uniqueness uses a daily hash that can't be reversed.
async function recordView(req, ip, page, loc, countStats = true) {
  const ua = String(req.headers['user-agent'] || '');
  if (BOT.test(ua)) return false;
  const g = geoOf(req), dev = deviceOf(ua), d = day(), k = `showcase:stats:${d}`;
  const visitor = sha(`${await getSecret()}|${d}|${ip}|${ua}`).slice(0, 20);
  const visit = { t: Date.now(), country: g.country, region: g.region, city: g.city, device: dev, page };
  if (loc && Number.isFinite(loc.lat) && Number.isFinite(loc.lon) && Math.abs(loc.lat) <= 90 && Math.abs(loc.lon) <= 180) {
    visit.lat = Math.round(loc.lat * 100) / 100; visit.lon = Math.round(loc.lon * 100) / 100; // ~1 km precision
  }
  await pipeline([
    ...(countStats ? [
      ['HINCRBY', k, 'views', 1], ['HINCRBY', k, `c:${g.country}`, 1], ['HINCRBY', k, `d:${dev}`, 1],
      ['EXPIRE', k, TTL], ['PFADD', `${k}:u`, visitor], ['EXPIRE', `${k}:u`, TTL],
    ] : []),
    ['LPUSH', 'showcase:visits', JSON.stringify(visit)], ['LTRIM', 'showcase:visits', 0, 199],
  ]);
  return visit;
}

const recordCount = (field) => {
  const k = `showcase:stats:${day()}`;
  return pipeline([['HINCRBY', k, field, 1], ['EXPIRE', k, TTL]]);
};

// Totals for the last `n` days, oldest first.
async function summary(n) {
  const days = Array.from({ length: n }, (_, i) => day(new Date(Date.now() - (n - 1 - i) * 864e5)));
  const res = await pipeline(days.flatMap((d) => [['HGETALL', `showcase:stats:${d}`], ['PFCOUNT', `showcase:stats:${d}:u`]]));
  const out = { days: [], countries: {}, devices: {}, projects: {}, contacts: {}, downloads: 0, views: 0, uniques: 0 };
  days.forEach((d, i) => {
    const flat = res[i * 2] || [], uniq = Number(res[i * 2 + 1] || 0), h = {};
    for (let j = 0; j < flat.length; j += 2) h[flat[j]] = Number(flat[j + 1]);
    out.days.push({ d, views: h.views || 0, uniques: uniq });
    out.views += h.views || 0; out.uniques += uniq; out.downloads += h.dl || 0;
    for (const [f, v] of Object.entries(h)) {
      const [p, ...rest] = f.split(':'), name = rest.join(':');
      if (p === 'c') out.countries[name] = (out.countries[name] || 0) + v;
      else if (p === 'd') out.devices[name] = (out.devices[name] || 0) + v;
      else if (p === 'p') out.projects[name] = (out.projects[name] || 0) + v;
      else if (p === 'l') out.contacts[name] = (out.contacts[name] || 0) + v;
    }
  });
  return out;
}
const recentVisits = async () => (await redis(['LRANGE', 'showcase:visits', 0, 49])).map((x) => parse(x, null)).filter(Boolean);

module.exports = { recordView, recordCount, summary, recentVisits, geoOf, deviceOf, clean };
