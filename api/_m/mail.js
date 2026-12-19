// Email through Resend's HTTPS API (free tier). Without RESEND_API_KEY nothing is sent.
const FROM = () => process.env.MAIL_FROM || 'Portfolio <onboarding@resend.dev>';

const mailReady = () => !!process.env.RESEND_API_KEY;

async function sendMail({ to, subject, text, replyTo }) {
  if (!mailReady() || !to) return { ok: false, reason: 'not_configured' };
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

module.exports = { sendMail, mailReady };
