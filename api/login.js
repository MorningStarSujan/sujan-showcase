const { makeToken, safeEqual } = require('./_lib');

module.exports = (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return res.status(500).json({ error: 'ADMIN_PASSWORD is not set on the server.' });
  const password = (req.body && req.body.password) || '';
  if (!safeEqual(password, expected)) return res.status(401).json({ error: 'Wrong password.' });
  res.status(200).json({ token: makeToken() });
};
