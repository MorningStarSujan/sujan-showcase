// Runs daily from vercel.json (cleanup every day, report on Mondays). Vercel sends "Authorization: Bearer <CRON_SECRET>".
const A = require('./_m/auth');
const { sendWeeklyReport } = require('./_m/report');
const { redis } = require('./_m/db');

module.exports = async (req, res) => {
  const secret = process.env.CRON_SECRET;
  const given = (req.headers.authorization || '').replace(/^Bearer /, '');
  if (!secret || !A.safeEqual(given, secret)) return res.status(401).json({ error: 'Unauthorized' });
  try {
    await A.pruneSecurityLog();
    await redis(['DEL', 'showcase:activity']); // data left by the removed Live activity feature
    if (new Date().getUTCDay() !== 1) return res.status(200).json({ ok: true, report: 'not today' });
    const r = await sendWeeklyReport();
    return res.status(r.ok ? 200 : 202).json(r);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Report failed.' });
  }
};
