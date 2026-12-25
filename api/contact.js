// Contact form (spam-protected) and the admin inbox.
const A = require('./_m/auth');
const { sendMail, mailReady, codeMail } = require('./_m/mail');
const { geoOf } = require('./_m/stats');
const { redis, pipeline, parse } = require('./_m/db');
const { getProfile, guard, sendError } = require('./_lib');

const KEY = 'showcase:messages';
const MIN_FILL_MS = 3000, MAX_AGE_MS = 2 * 60 * 60 * 1000;
const txt = (v, n) => String(v || '').replace(/\u0000/g, '').trim().slice(0, n);

async function formToken() {
  const t = String(Date.now());
  return `${t}.${await A.hmac('form:' + t)}`;
}
async function tokenAge(token) {
  const [t, sig] = String(token || '').split('.');
  if (!t || !sig || !A.safeEqual(sig, await A.hmac('form:' + t))) return -1;
  return Date.now() - Number(t);
}

/* ---------- Gmail verification (required before a message is accepted) ---------- */
const GMAIL = /^[a-z0-9._+-]{1,64}@(gmail|googlemail)\.com$/i;
const proofKey = (p) => `showcase:proof:${A.sha(p)}`;
const mailbox = (email) => email.toLowerCase().split('@')[0].split('+')[0].replace(/\./g, ''); // one limit per real inbox

async function sendCode(b, ip, res) {
  const email = txt(b.email, 120).toLowerCase();
  if (b.website) return res.status(200).json({ ok: true });
  if (await tokenAge(b.token) < 0) return res.status(400).json({ error: 'Please reload the page and try again.' });
  const profile = await getProfile();
  if (!profile.contactFormOn) return res.status(404).json({ error: 'The contact form is turned off.' });
  if (!GMAIL.test(email)) return res.status(400).json({ error: 'Please enter a Gmail address.', field: 'email' });
  if (!mailReady()) return res.status(503).json({ error: 'Email verification is not available right now.' });
  if (await A.hits('code-ip', ip, 3600) > 5 || await A.hits('code-to', mailbox(email), 3600) > 3 || await A.hits('code-all', 'all', 86400) > 100) {
    return res.status(429).json({ error: 'Too many codes requested. Please try again later.' });
  }
  const { id, code } = await A.createChallenge('message', { email });
  const sent = await sendMail({ to: email, subject: `Your verification code: ${code}`, fromName: profile.brand, ...codeMail('Use this code to send your message:', code, 'It expires in 10 minutes. If you did not ask for it, ignore this email.') });
  if (!sent.ok) { await A.dropChallenge(id); return res.status(502).json({ error: 'Could not send the code. Please try again later.' }); }
  return res.status(200).json({ challenge: id });
}

async function verifyCode(b, ip, res) {
  if (await A.hits('code-try', ip, 900) > 20) return res.status(429).json({ error: 'Too many attempts. Try again later.' });
  const ch = await A.getChallenge(b.challenge);
  if (!ch || ch.purpose !== 'message') return res.status(400).json({ error: 'This code has expired. Request a new one.' });
  // The counter is atomic, so parallel guesses cannot get past five tries.
  if (await A.hits('code-ch', String(b.challenge), 600) > 5 || !(await A.checkEmailCode(b.challenge, ch, b.code))) {
    return res.status(401).json({ error: 'That code is not correct.' });
  }
  await A.dropChallenge(b.challenge);
  const proof = A.rand(24);
  await redis(['SET', proofKey(proof), ch.data.email, 'EX', 1800]);
  return res.status(200).json({ proof });
}

module.exports = async (req, res) => {
  try {
    /* ---------- Visitors ---------- */
    if (req.method === 'GET' && req.query.token) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json({ token: await formToken() });
    }

    if (req.method === 'POST') {
      const b = req.body || {}, ip = A.clientIp(req);
      if (b.action === 'send-code') return await sendCode(b, ip, res);
      if (b.action === 'verify-code') return await verifyCode(b, ip, res);
      // Spam traps that look like success to a bot: a hidden field and a form that was filled in too fast.
      const age = await tokenAge(b.token);
      if (b.website) return res.status(200).json({ ok: true });
      if (age < MIN_FILL_MS) return res.status(age < 0 ? 400 : 429).json({ error: age < 0 ? 'Please reload the page and try again.' : 'That was quick. Please wait a moment and send again.' });
      if (age > MAX_AGE_MS) return res.status(400).json({ error: 'This form expired. Reload the page and try again.' });

      const profile = await getProfile();
      if (!profile.contactFormOn) return res.status(404).json({ error: 'The contact form is turned off.' });
      const name = txt(b.name, 80), email = txt(b.email, 120), message = txt(b.message, 2000);
      if (name.length < 2) return res.status(400).json({ error: 'Please enter your name.', field: 'name' });
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return res.status(400).json({ error: 'Please enter a valid email address.', field: 'email' });
      const verified = b.proof ? await redis(['GET', proofKey(String(b.proof))]) : null;
      if (!verified || verified !== email.toLowerCase()) return res.status(403).json({ error: 'Please verify your Gmail address first.', field: 'email', verify: true });
      if (message.length < 10) return res.status(400).json({ error: 'Please write a few more words.', field: 'message' });
      if ((message.match(/https?:\/\/|www\./gi) || []).length > 2) return res.status(400).json({ error: 'Please remove some links from your message.', field: 'message' });

      if (await A.hits('msg-h', ip, 3600) > 3 || await A.hits('msg-d', ip, 86400) > 8) return res.status(429).json({ error: 'You have sent several messages already. Please try again later.' });
      const fp = A.sha((email + message).toLowerCase()).slice(0, 20);
      if (await redis(['SET', `showcase:dup:${fp}`, '1', 'EX', 86400, 'NX']) === null) return res.status(409).json({ error: 'This message was already sent.' });

      if (await redis(['DEL', proofKey(String(b.proof))]) !== 1) return res.status(403).json({ error: 'Please verify your Gmail address again.', verify: true });
      const msg = { id: Date.now().toString(36) + A.rand(3), t: Date.now(), name, email, message, read: false, country: geoOf(req).country };
      await pipeline([['LPUSH', KEY, JSON.stringify(msg)], ['LTRIM', KEY, 0, 199]]);
      // The owner is emailed when email is configured; the inbox always has it either way.
      await sendMail({ to: A.adminEmail(await A.getAuth()), subject: `New portfolio message from ${name}`, text: `${name} <${email}>\n\n${message}`, replyTo: email });
      return res.status(201).json({ ok: true });
    }

    /* ---------- Admin inbox ---------- */
    if (!(await guard(req, res))) return;
    const list = async () => (await redis(['LRANGE', KEY, 0, 199])).map((x) => parse(x, null)).filter(Boolean);

    if (req.method === 'GET' && req.query.latest) { // tiny check used for new-message notifications
      res.setHeader('Cache-Control', 'no-store');
      const m = parse(await redis(['LINDEX', KEY, 0]), null);
      return res.status(200).json({ id: m ? m.id : '', t: m ? m.t : 0 });
    }
    if (req.method === 'GET') {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json({ messages: await list() });
    }
    const id = req.query.id;
    const all = await list(), idx = all.findIndex((m) => m.id === id);
    if (idx === -1) return res.status(404).json({ error: 'Message not found.' });
    if (req.method === 'PUT') all[idx].read = !!(req.body && req.body.read);
    else if (req.method === 'DELETE') all.splice(idx, 1);
    else return res.status(405).json({ error: 'Method not allowed' });
    await pipeline([['DEL', KEY], ...(all.length ? [['RPUSH', KEY, ...all.map((m) => JSON.stringify(m))]] : [])]);
    return res.status(200).json({ messages: all });
  } catch (e) {
    return sendError(res, e);
  }
};
