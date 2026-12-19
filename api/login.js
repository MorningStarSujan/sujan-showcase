// Sign-in, email OTP, authenticator (2FA), recovery and credential changes. One endpoint, action-based.
const A = require('./_m/auth');
const { sendMail, mailReady } = require('./_m/mail');
const { sendError, activity } = require('./_lib');

const fail = (res, code, error, extra = {}) => res.status(code).json({ error, ...extra });
const validId = (s) => /^[A-Za-z0-9._@-]{3,40}$/.test(s);
const validEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s) && s.length <= 120;
const validPassword = (s) => typeof s === 'string' && s.length >= 10 && s.length <= 128;
const emailActive = (auth) => mailReady() && !!A.adminEmail(auth);

async function sendCode(to, purpose, code) {
  const what = { login: 'sign in', reset: 'reset your password', change: 'confirm a change to your admin account' }[purpose];
  return sendMail({ to, subject: `Your verification code: ${code}`, text: `Use this code to ${what}:\n\n${code}\n\nIt expires in 10 minutes. If you did not ask for it, ignore this email and consider changing your password.` });
}

async function issue(auth, req, res, how) {
  await A.clearHits('login', A.clientIp(req));
  await A.logSecurity(req, 'signin', true, how);
  activity('admin', 'Admin signed in');
  return res.status(200).json({ token: await A.makeToken(auth.sv), adminId: auth.id });
}

// What still has to be proven after the password. Returns the next stage name or '' when done.
const nextStage = (auth, after) => {
  const order = [];
  if (emailActive(auth)) order.push('otp');
  if (auth.totp && auth.totp.on) order.push('totp');
  const i = after ? order.indexOf(after) + 1 : 0;
  return order[i] || '';
};

module.exports = async (req, res) => {
  if (req.method !== 'POST') return fail(res, 405, 'Method not allowed');
  const b = req.body || {}, ip = A.clientIp(req);
  try {
    switch (b.action || 'login') {
      case 'login': {
        if (await A.peek('login', ip) >= 8) return fail(res, 429, 'Too many failed attempts. Try again in 15 minutes.');
        const { ok, auth, missingEnv } = await A.checkCredentials(String(b.adminId || ''), String(b.password || ''));
        if (missingEnv) return fail(res, 500, 'ADMIN_ID and ADMIN_PASSWORD are not set on the server. Add them to the environment and restart.');
        if (!ok) {
          const n = await A.hits('login', ip, 900);
          await A.logSecurity(req, 'signin', false, 'Wrong ID or password');
          return fail(res, 401, n >= 8 ? 'Too many failed attempts. Try again in 15 minutes.' : 'Invalid Admin ID or password.');
        }
        const stage = nextStage(auth, '');
        if (!stage) return issue(auth, req, res, 'password');
        if (stage === 'otp') {
          const { id, code } = await A.createChallenge('login', {});
          const sent = await sendCode(A.adminEmail(auth), 'login', code);
          if (!sent.ok) { await A.dropChallenge(id); return fail(res, 502, 'Could not send the verification email. Check the email settings and try again.'); }
          return res.status(200).json({ step: 'otp', challenge: id, hint: A.maskEmail(A.adminEmail(auth)), totp: !!(auth.totp && auth.totp.on) });
        }
        const { id } = await A.createChallenge('login', {}, 'totp');
        return res.status(200).json({ step: 'totp', challenge: id });
      }

      case 'verify': {
        if (await A.peek('verify', ip) >= 20) return fail(res, 429, 'Too many attempts. Try again later.');
        const ch = await A.getChallenge(b.challenge);
        if (!ch || ch.purpose !== 'login') return fail(res, 400, 'This code has expired. Sign in again.');
        const auth = await A.getAuth();
        if (!auth) return fail(res, 400, 'Sign in again.');
        let ok = false;
        if (ch.stage === 'otp') {
          ok = await A.checkEmailCode(b.challenge, ch, b.code);
          // A backup code can stand in for an email that never arrives.
          if (!ok && auth.totp && auth.totp.on && /^[0-9a-f]{5}-[0-9a-f]{5}$/i.test(String(b.code || '').trim())) ok = await A.checkSecondFactor(auth, b.code);
        } else {
          ch.tries += 1; await A.saveChallenge(b.challenge, ch);
          ok = ch.tries <= 5 && await A.checkSecondFactor(auth, b.code);
        }
        if (!ok) {
          await A.hits('verify', ip, 900);
          await A.logSecurity(req, 'verify', false, ch.stage);
          return fail(res, 401, 'That code is not correct.');
        }
        const next = nextStage(auth, ch.stage);
        if (!next || (ch.stage === 'otp' && b.code && /-/.test(String(b.code)))) { await A.dropChallenge(b.challenge); return issue(auth, req, res, ch.stage === 'otp' ? 'email code' : '2FA'); }
        ch.stage = next; ch.tries = 0; await A.saveChallenge(b.challenge, ch);
        return res.status(200).json({ step: next, challenge: b.challenge });
      }

      case 'resend': {
        const ch = await A.getChallenge(b.challenge);
        const auth = await A.getAuth();
        if (!ch || ch.stage !== 'otp' || !auth) return fail(res, 400, 'Sign in again.');
        if (Date.now() - ch.sentAt < 45000) return fail(res, 429, 'Please wait a moment before asking for another code.');
        if (await A.hits('resend', ip, 3600) > 10) return fail(res, 429, 'Too many codes requested. Try again later.');
        const n = await A.createChallenge(ch.purpose, ch.data);
        await A.dropChallenge(b.challenge);
        const sent = await sendCode(A.adminEmail(auth), ch.purpose, n.code);
        if (!sent.ok) return fail(res, 502, 'Could not send the verification email.');
        return res.status(200).json({ step: 'otp', challenge: n.id });
      }

      case 'forgot': {
        if (await A.hits('forgot', ip, 3600) > 3) return fail(res, 429, 'Too many requests. Try again in an hour.');
        const auth = await A.getAuth();
        const to = auth ? A.adminEmail(auth) : process.env.ADMIN_EMAIL;
        if (!mailReady() || !to) return fail(res, 400, 'Email recovery is not set up. Add ADMIN_EMAIL and RESEND_API_KEY on the server (see README).');
        const { id, code } = await A.createChallenge('reset', {});
        await sendCode(to, 'reset', code);
        await A.logSecurity(req, 'recovery', true, 'Code requested');
        // The same answer is returned whatever happens, so the form never confirms anything to a stranger.
        return res.status(200).json({ step: 'reset', challenge: id, hint: A.maskEmail(to), totp: !!(auth && auth.totp && auth.totp.on) });
      }

      case 'reset': {
        if (await A.peek('verify', ip) >= 20) return fail(res, 429, 'Too many attempts. Try again later.');
        const ch = await A.getChallenge(b.challenge);
        if (!ch || ch.purpose !== 'reset') return fail(res, 400, 'This code has expired. Start again.');
        if (!validPassword(b.newPassword)) return fail(res, 400, 'Use a password of at least 10 characters.');
        let auth = await A.getAuth();
        if (!(await A.checkEmailCode(b.challenge, ch, b.code))) { await A.hits('verify', ip, 900); await A.logSecurity(req, 'recovery', false, 'Wrong code'); return fail(res, 401, 'That code is not correct.'); }
        if (!auth) { // never signed in since setup: create the record from the environment ID
          if (!process.env.ADMIN_ID) return fail(res, 500, 'ADMIN_ID is not set.');
          auth = { id: process.env.ADMIN_ID, email: process.env.ADMIN_EMAIL || '', sv: 1, totp: null, backup: [], createdAt: Date.now() };
        }
        if (auth.totp && auth.totp.on && !(await A.checkSecondFactor(auth, b.totp))) return fail(res, 401, 'Enter a valid authenticator or backup code too.');
        auth.pw = await A.hashPassword(b.newPassword); auth.sv = Number(auth.sv || 1) + 1;
        await A.saveAuth(auth); await A.dropChallenge(b.challenge);
        await A.logSecurity(req, 'password-reset', true, 'All sessions signed out');
        return res.status(200).json({ ok: true });
      }

      default: break;
    }

    /* ---------- Signed-in actions ---------- */
    if (!(await A.isAdmin(req))) return fail(res, 401, 'Sign in again.');
    const auth = await A.getAuth();
    switch (b.action) {
      case 'me':
        return res.status(200).json({
          adminId: auth.id, email: A.maskEmail(A.adminEmail(auth)), emailReady: emailActive(auth),
          mailConfigured: mailReady(), totp: !!(auth.totp && auth.totp.on), backupLeft: (auth.backup || []).length,
        });

      case 'log':
        return res.status(200).json({ log: await A.readSecurityLog() });

      case 'logout-all':
        auth.sv = Number(auth.sv || 1) + 1; await A.saveAuth(auth);
        await A.logSecurity(req, 'logout-all', true, 'All devices signed out');
        return res.status(200).json({ ok: true });

      case 'test-mail': {
        const r = await sendMail({ to: A.adminEmail(auth), subject: 'Test email', text: 'Email is working. Verification codes and weekly reports will arrive here.' });
        return r.ok ? res.status(200).json({ ok: true }) : fail(res, 502, mailReady() ? 'The email service rejected the message. With the free Resend plan the address must match your Resend account email.' : 'Email is not configured yet.');
      }

      case 'change-start': {
        const kind = b.kind, value = String(b.value || '').trim();
        if (await A.hits('change', ip, 900) > 6) return fail(res, 429, 'Too many attempts. Try again later.');
        const cur = await A.checkCredentials(auth.id, String(b.current || ''));
        if (!cur.ok) { await A.logSecurity(req, 'change', false, 'Wrong current password'); return fail(res, 401, 'Your current password is not correct.'); }
        const data = { kind };
        if (kind === 'id') { if (!validId(value)) return fail(res, 400, 'Use 3–40 letters, numbers or . _ - @'); data.value = value; }
        else if (kind === 'email') { if (!validEmail(value)) return fail(res, 400, 'Enter a valid email address.'); data.value = value; }
        else if (kind === 'password') { if (!validPassword(value)) return fail(res, 400, 'Use a password of at least 10 characters.'); data.value = await A.hashPassword(value); }
        else return fail(res, 400, 'Unknown change.');
        const stage = emailActive(auth) ? 'otp' : (auth.totp && auth.totp.on ? 'totp' : '');
        if (!stage) return apply(auth, data, req, res);
        const c = await A.createChallenge('change', data, stage);
        if (stage === 'otp') {
          const sent = await sendCode(A.adminEmail(auth), 'change', c.code);
          if (!sent.ok) { await A.dropChallenge(c.id); return fail(res, 502, 'Could not send the verification email.'); }
        }
        return res.status(200).json({ step: stage, challenge: c.id, hint: A.maskEmail(A.adminEmail(auth)) });
      }

      case 'change-confirm': {
        const ch = await A.getChallenge(b.challenge);
        if (!ch || ch.purpose !== 'change') return fail(res, 400, 'This code has expired. Start again.');
        let ok = ch.stage === 'otp' ? await A.checkEmailCode(b.challenge, ch, b.code) : await A.checkSecondFactor(auth, b.code);
        if (!ok) { await A.logSecurity(req, 'change', false, 'Wrong code'); return fail(res, 401, 'That code is not correct.'); }
        await A.dropChallenge(b.challenge);
        return apply(auth, ch.data, req, res);
      }

      case 'totp-setup': {
        const secret = A.newTotpSecret();
        auth.totpPending = await A.sealSecret(secret); await A.saveAuth(auth);
        const uri = `otpauth://totp/${encodeURIComponent('Portfolio admin')}:${encodeURIComponent(auth.id)}?secret=${secret}&issuer=${encodeURIComponent('Portfolio admin')}`;
        return res.status(200).json({ secret, uri });
      }

      case 'totp-enable': {
        if (!auth.totpPending) return fail(res, 400, 'Start the setup again.');
        const secret = await A.openSecret(auth.totpPending);
        const step = A.matchTotp(secret, b.code);
        if (!step) return fail(res, 401, 'That code is not correct. Check the time on your phone.');
        const codes = A.newBackupCodes();
        auth.totp = { on: true, enc: auth.totpPending, last: step }; delete auth.totpPending;
        auth.backup = codes.map((c) => A.sha(c)); await A.saveAuth(auth);
        await A.logSecurity(req, '2fa-enabled', true);
        return res.status(200).json({ ok: true, backupCodes: codes });
      }

      case 'totp-disable': {
        const cur = await A.checkCredentials(auth.id, String(b.current || ''));
        if (!cur.ok) return fail(res, 401, 'Your current password is not correct.');
        if (!(await A.checkSecondFactor(auth, b.code))) return fail(res, 401, 'That code is not correct.');
        auth.totp = null; auth.backup = []; delete auth.totpPending; await A.saveAuth(auth);
        await A.logSecurity(req, '2fa-disabled', true);
        return res.status(200).json({ ok: true });
      }

      default: return fail(res, 400, 'Unknown request.');
    }
  } catch (e) { return sendError(res, e); }
};

async function apply(auth, data, req, res) {
  if (data.kind === 'id') auth.id = data.value;
  if (data.kind === 'email') auth.email = data.value;
  if (data.kind === 'password') auth.pw = data.value;
  // A new ID or password ends every other session; this one gets a fresh token.
  if (data.kind !== 'email') auth.sv = Number(auth.sv || 1) + 1;
  await A.saveAuth(auth);
  await A.logSecurity(req, 'change-' + data.kind, true);
  return res.status(200).json({ ok: true, token: await A.makeToken(auth.sv), adminId: auth.id });
}
