// Email through Gmail SMTP (free, reaches any address) or Resend's HTTPS API. With neither, nothing is sent.
const tls = require('tls');

const gmail = () => ({ user: (process.env.GMAIL_USER || '').trim(), pass: (process.env.GMAIL_APP_PASSWORD || '').replace(/\s/g, '') });
const oneLine = (v) => String(v).replace(/[\r\n<>]+/g, ' ').trim();
const b64 = (v) => Buffer.from(String(v), 'utf8').toString('base64');

// A minimal SMTP client over TLS, so no extra package is needed.
function smtpSend({ to, subject, text, html, replyTo, fromName }, connect = () => tls.connect({ host: 'smtp.gmail.com', port: 465, servername: 'smtp.gmail.com' })) {
  const { user, pass } = gmail();
  const rcpt = oneLine(to);
  // Plain text plus HTML, when both are given, is what mail filters expect from a legitimate sender.
  const lines = (v) => b64(v).match(/.{1,76}/g) || [];
  const part = (type, v) => [`Content-Type: ${type}; charset=utf-8`, 'Content-Transfer-Encoding: base64', '', ...lines(v)];
  const boundary = `b_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`;
  const content = html
    ? [`Content-Type: multipart/alternative; boundary="${boundary}"`, '', `--${boundary}`, ...part('text/plain', text), `--${boundary}`, ...part('text/html', html), `--${boundary}--`]
    : part('text/plain', text);
  const body = [
    `From: =?UTF-8?B?${b64(oneLine(fromName || 'Portfolio').slice(0, 60))}?= <${user}>`, `To: <${rcpt}>`, ...(replyTo ? [`Reply-To: <${oneLine(replyTo)}>`] : []),
    `Subject: =?UTF-8?B?${b64(oneLine(subject).slice(0, 200))}?=`, `Date: ${new Date().toUTCString()}`,
    ...(html ? ['Auto-Submitted: auto-generated'] : []),
    'MIME-Version: 1.0', ...content, '.',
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
const FROM = (name) => process.env.MAIL_FROM || `${oneLine(name || 'Portfolio').replace(/[",;:@\\()\[\]]+/g, ' ').trim().slice(0, 60) || 'Portfolio'} <onboarding@resend.dev>`;

const escHtml = (v) => String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// Text and HTML bodies for a one-time code. No links or images, which filters tend to distrust.
function codeMail(intro, code, outro) {
  return {
    text: `${intro}\n\n${code}\n\n${outro}`,
    html: `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#1f2430"><p>${escHtml(intro)}</p><p style="font-size:28px;font-weight:bold;letter-spacing:4px">${escHtml(code)}</p><p>${escHtml(outro)}</p></body></html>`,
  };
}

const gmailReady = () => !!(gmail().user && gmail().pass);
const mailReady = () => gmailReady() || !!process.env.RESEND_API_KEY;

async function sendMail({ to, subject, text, html, replyTo, fromName }) {
  if (!mailReady() || !to) return { ok: false, reason: 'not_configured' };
  if (gmailReady()) return smtpSend({ to, subject, text, html, replyTo, fromName });
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: FROM(fromName), to: [to], subject: String(subject).replace(/[\r\n]+/g, ' ').slice(0, 200), text, ...(html ? { html } : {}),
        ...(replyTo ? { reply_to: replyTo } : {}),
      }),
    });
    if (!r.ok) return { ok: false, reason: 'rejected', status: r.status };
    return { ok: true };
  } catch { return { ok: false, reason: 'network' }; }
}

module.exports = { sendMail, mailReady, smtpSend, codeMail };
