// Consent-based analytics events, the public "something changed" version check and the admin live feed.
const A = require('./_m/auth');
const S = require('./_m/stats');
const { redis, parse } = require('./_m/db');
const { K, getProfile, guard, activity, sendError } = require('./_lib');

const KEY = /^[\w:.\- ]{1,60}$/;
const TYPES = new Set(['view', 'loc', 'click', 'download']);

module.exports = async (req, res) => {
  try {
    if (req.method === 'GET') {
      const q = req.query || {};
      if (q.v) { // tiny, edge-cached: lets open pages notice edits without each one hitting the database
        res.setHeader('Cache-Control', 'public, s-maxage=10, stale-while-revalidate=30');
        return res.status(200).json({ v: Number(await redis(['GET', K.ver]) || 0) });
      }
      if (!(await guard(req, res))) return;
      res.setHeader('Cache-Control', 'no-store');
      if (q.stats) return res.status(200).json(await S.summary(Math.min(90, Math.max(1, Number(q.stats) || 7))));
      if (q.visits) return res.status(200).json({ visits: await S.recentVisits() });
      if (q.feed) {
        const since = Number(q.since) || 0;
        const items = (await redis(['LRANGE', K.activity, 0, 59])).map((x) => parse(x, null)).filter((e) => e && e.t > since);
        return res.status(200).json({ items, now: Date.now() });
      }
      return res.status(400).json({ error: 'Unknown request.' });
    }

    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
    const b = req.body || {}, ip = A.clientIp(req);
    // The page only sends events after the visitor accepted analytics; the server refuses anything else.
    if (b.consent !== true || !TYPES.has(b.t) || !KEY.test(String(b.k || ''))) return res.status(204).end();
    const profile = await getProfile();
    if (!profile.analyticsOn) return res.status(204).end();
    if (await A.hits('track', ip, 3600) > 200) return res.status(204).end();

    if (b.t === 'view' || b.t === 'loc') {
      const loc = profile.locationOn && b.loc ? { lat: Number(b.loc.lat), lon: Number(b.loc.lon) } : null;
      if (b.t === 'loc' && !loc) return res.status(204).end();
      const v = await S.recordView(req, ip, b.k, loc, b.t === 'view');
      if (v && b.t === 'view') activity('visit', `Visit from ${v.city ? v.city + ', ' : ''}${v.country} (${v.device})`);
    } else if (b.t === 'click') {
      const [kind, ...rest] = String(b.k).split(':');
      if (kind === 'project' || kind === 'contact') await S.recordCount(`${kind === 'project' ? 'p' : 'l'}:${rest.join(':').slice(0, 40)}`);
      else if (kind === 'cert') await S.recordCount(`l:certificate`);
      activity('click', `Click: ${b.k}`);
    } else if (b.t === 'download') {
      await S.recordCount('dl');
      activity('download', 'Résumé downloaded');
    }
    return res.status(204).end();
  } catch (e) {
    return sendError(res, e);
  }
};
