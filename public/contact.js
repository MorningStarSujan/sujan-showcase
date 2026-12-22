// Contact section: icon cards (addresses stay hidden), Copy Email, and the spam-protected message form.
const ICONS = {
  mail: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/></svg>',
  phone: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/></svg>',
};
const contactLinks = (p) => (p.contactLinks || []).filter((l) => l.visible !== false);
const contactVisible = (p) => contactLinks(p).length > 0 || p.contactFormOn !== false;

function iconFor(l) {
  if (/^mailto:/i.test(l.href)) return ICONS.mail;
  if (/^tel:/i.test(l.href)) return ICONS.phone;
  return `<img src="${faviconUrl(l.href)}" alt="" width="26" height="26" loading="lazy" decoding="async" data-fb="${esc((l.label[0] || '•').toUpperCase())}">`;
}

function renderContact(p) {
  const list = $('#contactList');
  list.replaceChildren();
  contactLinks(p).forEach((l) => {
    const li = document.createElement('li');
    const mail = /^mailto:/i.test(l.href);
    const external = /^https?:/i.test(l.href);
    li.className = 'contact-card reveal';
    li.innerHTML = `<a class="contact-link" href="${esc(l.href)}" ${external ? 'target="_blank" rel="noopener noreferrer"' : ''} data-track="click" data-k="contact:${esc(l.label)}">
        <span class="c-icon">${iconFor(l)}</span><strong>${esc(l.label)}</strong></a>
      ${mail ? `<button type="button" class="btn btn-sm copy-mail" data-email="${esc(l.href.replace(/^mailto:/i, '').split('?')[0])}">${esc(t('copy_email'))}</button>` : ''}`;
    list.appendChild(li);
  });
  const h = $('#contactHeading'), i = $('#contactIntro');
  h.textContent = p.contactHeading || ''; h.hidden = !p.contactHeading;
  i.textContent = p.contactIntro || ''; i.hidden = !p.contactIntro;
  $('#contactForm').hidden = p.contactFormOn === false;
  if (p.contactFormOn !== false) ensureToken();
  $('#contact').hidden = !contactVisible(p);
  reveal($('#contact'));
}

$('#contactList').addEventListener('click', async (e) => {
  const b = e.target.closest('.copy-mail'); if (!b) return;
  const addr = b.dataset.email;
  try { await navigator.clipboard.writeText(addr); }
  catch { const ta = Object.assign(document.createElement('textarea'), { value: addr }); document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); }
  b.textContent = t('copied');
  setTimeout(() => { b.textContent = t('copy_email'); }, 1800);
});
document.addEventListener('langchange', () => document.querySelectorAll('.copy-mail').forEach((b) => { b.textContent = t('copy_email'); }));

/* ---------- Message form ---------- */
let formToken = '', tokenAt = 0;
async function ensureToken() {
  if (formToken && Date.now() - tokenAt < 90 * 60 * 1000) return;
  try { formToken = (await (await fetch('/api/contact?token=1')).json()).token || ''; tokenAt = Date.now(); } catch { /* retried on submit */ }
}

const form = $('#contactForm');

/* ---------- Gmail verification: sending stays blocked until it succeeds ---------- */
let challengeId = '', proof = '', provenEmail = '';
const emailValue = () => form.elements.email.value.trim().toLowerCase();
function verifyNote(key, kind, text) {
  const el = $('#cf-vmsg');
  if (key) el.dataset.i18n = key; else delete el.dataset.i18n;
  el.textContent = text || t(key); el.className = 'msg ' + (kind || '');
}
function resetVerify() {
  challengeId = proof = provenEmail = '';
  $('#cf-send').disabled = true; $('#cf-code').value = ''; $('#cf-code-box').hidden = true; $('#cf-code-send').hidden = false;
  verifyNote('verify_first');
}
async function contactCall(body) {
  const r = await fetch('/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || t('send_error'));
  return j;
}
$('#cf-code-send').addEventListener('click', async (e) => {
  const btn = e.currentTarget, email = emailValue();
  if (!/^[^\s@]+@(gmail|googlemail)\.com$/.test(email)) return verifyNote('gmail_only', 'err');
  btn.disabled = true; verifyNote('sending');
  try {
    await ensureToken();
    const j = await contactCall({ action: 'send-code', email, token: formToken, website: form.elements.website.value });
    if (emailValue() === email) { challengeId = j.challenge; provenEmail = email; $('#cf-code-box').hidden = false; verifyNote('code_sent', 'ok'); $('#cf-code').focus(); }
  } catch (err) { verifyNote('', 'err', err.message); }
  btn.disabled = false;
});
async function checkCode() {
  const btn = $('#cf-code-check'), email = provenEmail;
  btn.disabled = true;
  try {
    const j = await contactCall({ action: 'verify-code', challenge: challengeId, code: $('#cf-code').value.trim() });
    if (provenEmail === email && emailValue() === email) {
      proof = j.proof; $('#cf-code-box').hidden = true; $('#cf-code-send').hidden = true; $('#cf-send').disabled = false; verifyNote('verified', 'ok');
    }
  } catch (err) { verifyNote('', 'err', err.message); }
  btn.disabled = false;
}
$('#cf-code-check').addEventListener('click', checkCode);
$('#cf-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); checkCode(); } });
form.elements.email.addEventListener('input', () => { if (provenEmail && emailValue() !== provenEmail) resetVerify(); });

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!proof || emailValue() !== provenEmail) return verifyNote('verify_first', 'err');
  const msg = $('#cf-msg'), btn = $('#cf-send'), fd = new FormData(form);
  const say = (text, kind) => { msg.textContent = text; msg.className = 'msg ' + (kind || ''); };
  form.querySelectorAll('[aria-invalid]').forEach((x) => x.removeAttribute('aria-invalid'));
  if (!formToken) await ensureToken();
  btn.disabled = true; say(t('sending'));
  try {
    const r = await fetch('/api/contact', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: fd.get('name'), email: fd.get('email'), message: fd.get('message'), website: fd.get('website'), token: formToken, proof }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      if (j.verify) resetVerify();
      if (j.field) form.elements[j.field]?.setAttribute('aria-invalid', 'true');
      if (r.status === 400 && !j.field) formToken = '';
      say(j.error || t('send_error'), 'err');
    } else { form.reset(); resetVerify(); formToken = ''; say(t('sent'), 'ok'); ensureToken(); }
  } catch { say(t('send_error'), 'err'); }
  btn.disabled = !proof;
});
