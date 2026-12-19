// Runs weekly from vercel.json. Vercel sends "Authorization: Bearer <CRON_SECRET>".
const A = require('./_m/auth');
const { sendWeeklyReport } = require('./_m/report');

module.exports = async (req, res) => {
  const secret = process.env.CRON_SECRET;
  const given = (req.headers.authorization || '').replace(/^Bearer /, '');
  if (!secret || !A.safeEqual(given, secret)) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const r = await sendWeeklyReport();
    return res.status(r.ok ? 200 : 202).json(r);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Report failed.' });
  }
};
