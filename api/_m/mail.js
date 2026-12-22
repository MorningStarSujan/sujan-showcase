// Email through Gmail SMTP (free, reaches any address) or Resend's HTTPS API. With neither, nothing is sent.
const tls = require('tls');

const gmail = () => ({ user: (process.env.GMAIL_USER || '').trim(), pass: (process.env.GMAIL_APP_PASSWORD || '').replace(/\s/g, '') });
const oneLine = (v) => String(v).replace(/[\r\n<>]+/g, ' ').trim();
const b64 = (v) => Buffer.from(String(v), 'utf8').toString('base64');

// A minimal SMTP client over TLS, so no extra package is needed.
function smtpSend({ to, subject, text, replyTo }, connect = () => tls.connect({ host: 'smtp.gmail.com', port: 465, servername: 'smtp.gmail.com' })) {
  const { user, pass } = gmail();
  const rcpt = oneLine(to);
  const body = [
    `From: Portfolio <${user}>`, `To: <${rcpt}>`, ...(replyTo ? [`Reply-To: <${oneLine(replyTo)}>`] : []),
    `Subject: =?UTF-8?B?${b64(oneLine(subject).slice(0, 200))}?=`, `Date: ${new Date().toUTCString()}`,
    'MIME-Version: 1.0', 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64', '',
    ...(b64(text).match(/.{1,76}/g) || []), '.',
  ].join('\r\n');
  const steps = [[220], [250, 'EHLO portfolio'], [235, `AUTH PLAIN ${b64(`\0${user}\0${pass}`)}`], [250, `MAIL FROM:<${user}>`], [250, `RCPT TO:<${rcpt}>`], [354, 'DATA'], [250, body]];
  return new Promise((done) => {
    let i = 0, buf = '';
    const sock = connect();
    const end = (result) => { sock.removeAllListeners('data'); sock.end(); done(result); };
    sock.setTimeout(8000, () => { sock.destroy(); done({ ok: false, reason: 'network' }); });
    sock.on('error', () => done({ ok: false, reason: 'network' }));
    sock.on('data', (d) => {
      buf += d;
      const last = buf.trimEnd().split('\n').pop();
      if (!buf.endsWith('\n') || !/^\d{3} /.test(last)) return; // reply not complete yet
      const code = Number(last.slice(0, 3)); buf = '';
      if (code !== steps[i][0]) return end({ ok: false, reason: 'rejected', status: code });
      if (++i === steps.length) return end({ ok: true });
      sock.write(steps[i][1] + '\r\n');
    });
  });
}
const FROM = () => process.env.MAIL_FROM || 'Portfolio <onboarding@resend.dev>';

const gmailReady = () => !!(gmail().user && gmail().pass);
const mailReady = () => gmailReady() || !!process.env.RESEND_API_KEY;

async function sendMail({ to, subject, text, replyTo }) {
  if (!mailReady() || !to) return { ok: false, reason: 'not_configured' };
  if (gmailReady()) return smtpSend({ to, subject, text, replyTo });
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: FROM(), to: [to], subject: String(subject).replace(/[\r\n]+/g, ' ').slice(0, 200), text,
        ...(replyTo ? { reply_to: replyTo } : {}),
      }),
    });
    if (!r.ok) return { ok: false, reason: 'rejected', status: r.status };
    return { ok: true };
  } catch { return { ok: false, reason: 'network' }; }
}

module.exports = { sendMail, mailReady, smtpSend };
