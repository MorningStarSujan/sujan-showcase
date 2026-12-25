// Admin core: API helper, sign-in flow (password → authenticator), navigation, and the settings forms.
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// The session is kept in localStorage so it survives closing the tab or browser.
const stored = (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
function storeSession() { try { localStorage.setItem('admin_token', token); localStorage.setItem('admin_id', adminId); } catch { /* storage unavailable */ } }
let token = stored('admin_token');
let adminId = stored('admin_id');
let profile = {}, projects = [], testimonials = [], certificates = [], messages = [], secInfo = null, stats7 = null;
let editing = null;
const onView = {};      // view name -> function run when the view opens (set by the other admin scripts)
const loadHooks = [];   // run after the data has loaded
const fillHooks = [];   // run after the forms were filled

function say(el, text, kind) { el.textContent = text || ''; el.className = 'msg ' + (kind || ''); }
const fmtTime = (t) => new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
const armed = (btn, label, action) => { // two-step confirm without dialogs
  if (btn.dataset.armed !== '1') { btn.dataset.armed = '1'; btn.textContent = 'Confirm?'; setTimeout(() => { btn.dataset.armed = ''; btn.textContent = label; }, 3000); return; }
  btn.dataset.armed = ''; btn.textContent = label; action();
};

async function api(path, opts = {}) {
  const sent = token;
  const r = await fetch(path, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
  });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && sent && sent === token && !path.startsWith('/api/login')) {
    const newer = stored('admin_token'); // another tab may have just received a fresh token
    if (newer && newer !== token) { token = newer; adminId = stored('admin_id'); return api(path, opts); }
    logout('Session expired. Sign in again.');
  }
  if (!r.ok) throw new Error(j.error || 'Request failed.');
  return j;
}
const post = (path, body) => api(path, { method: 'POST', body: JSON.stringify(body) });
const put = (path, body) => api(path, { method: 'PUT', body: JSON.stringify(body) });
const authCall = (body) => post('/api/login', body);

/* ---------- Sign-in flow ---------- */
let challenge = '';
function step(name) {
  $$('[data-step]').forEach((s) => { s.hidden = s.dataset.step !== name; });
  const first = $(`[data-step="${name}"] input`); if (first) first.focus();
}
function show(loggedIn) {
  $('#login').hidden = loggedIn; $('#app').hidden = !loggedIn;
  $('#who').textContent = loggedIn && adminId ? 'Signed in as ' + adminId : '';
}
function logout(note) {
  token = ''; adminId = ''; challenge = '';
  try { localStorage.removeItem('admin_token'); localStorage.removeItem('admin_id'); } catch { /* storage unavailable */ }
  show(false); step('login'); say($('#loginMsg'), note, 'err');
  if (typeof stopPolling === 'function') stopPolling();
}
function finish(j) {
  token = j.token; adminId = j.adminId || '';
  storeSession();
  ['#pw', '#totpCode', '#resetCode', '#resetPw', '#resetPw2', '#resetTotp'].forEach((s) => { $(s).value = ''; });
  show(true); go('dashboard'); loadAll();
}
function handleAuth(j) {
  if (j.token) return finish(j);
  challenge = j.challenge;
  if (j.step === 'totp') step('totp');
}
async function guarded(btn, fn) {
  btn.disabled = true; say($('#loginMsg'), '');
  try { await fn(); } catch (e) { say($('#loginMsg'), e.message, 'err'); }
  btn.disabled = false;
}
$('#signin').onclick = (e) => guarded(e.currentTarget, async () => handleAuth(await authCall({ action: 'login', adminId: $('#adminId').value.trim(), password: $('#pw').value })));
$('#totpGo').onclick = (e) => guarded(e.currentTarget, async () => handleAuth(await authCall({ action: 'verify', challenge, code: $('#totpCode').value.trim() })));
$('#forgotLink').onclick = (e) => guarded(e.currentTarget, async () => {
  const j = await authCall({ action: 'forgot' });
  challenge = j.challenge; $('#resetHint').textContent = `Enter the code sent to ${j.hint} and choose a new password.`;
  $('#resetTotpField').hidden = !j.totp; step('reset');
});
$('#resetGo').onclick = (e) => guarded(e.currentTarget, async () => {
  if ($('#resetPw').value !== $('#resetPw2').value) throw new Error('The two passwords do not match.');
  await authCall({ action: 'reset', challenge, code: $('#resetCode').value.trim(), newPassword: $('#resetPw').value, totp: $('#resetTotp').value.trim() });
  step('login'); say($('#loginMsg'), 'Password changed. Sign in with your new password.', 'ok');
});
$$('[data-back]').forEach((b) => { b.onclick = () => { step('login'); challenge = ''; }; });
['#adminId', '#pw'].forEach((s) => $(s).addEventListener('keydown', (e) => e.key === 'Enter' && $('#signin').click()));
$('#totpCode').addEventListener('keydown', (e) => e.key === 'Enter' && $('#totpGo').click());
$('#logout').onclick = () => logout();
// Keep other open admin tabs in step with sign-out and token changes.
window.addEventListener('storage', (e) => {
  if (e.key !== 'admin_token' && e.key !== null) return;
  const next = stored('admin_token');
  if (!next) { if (token) logout(); return; }
  const wasOut = !token;
  token = next; adminId = stored('admin_id');
  if (wasOut) { show(true); go('dashboard'); loadAll(); }
});

/* ---------- Navigation ---------- */
function go(view) {
  $$('[data-view]').forEach((s) => { s.hidden = s.dataset.view !== view; });
  $$('.side [data-go]').forEach((b) => (b.dataset.go === view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  window.scrollTo({ top: 0 });
  const cur = $('.side [aria-current="page"]'); if (cur) cur.scrollIntoView({ inline: 'center', block: 'nearest' });
  Object.keys(onView).forEach((k) => { if (k !== view && onView[k].leave) onView[k].leave(); });
  if (onView[view] && onView[view].enter) onView[view].enter();
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); });

/* ---------- Data ---------- */
// Saving stays disabled until the saved values arrive, so a blank form can't overwrite them.
const lock = (selector, on) => $$(selector).forEach((b) => { b.disabled = on; });
const CONTROLS = '[data-save], #addNav, #addContact, #photoPick, #photoRemove, #save, [data-pick], [data-item-save]';

async function loadAll() {
  say($('#dashMsg'), 'Loading…');
  lock(CONTROLS, true);
  if (typeof startPolling === 'function') startPolling(); // alerts must not depend on the other data loading
  const failed = (e) => say($('#dashMsg'), e.message + ' Reload the page to try again.', 'err');
  await Promise.all([
    api('/api/profile').then((j) => { profile = j.profile; fillForms(); renderPhoto(); renderDashboard(); }),
    api('/api/projects?all=1').then((j) => { projects = j.projects; renderList(); renderDashboard(); }),
    api('/api/items?type=testimonials').then((j) => { testimonials = j.items; renderItems('testimonials'); renderDashboard(); }),
    api('/api/items?type=certificates').then((j) => { certificates = j.items; renderItems('certificates'); renderDashboard(); }),
  ]).then(() => { lock(CONTROLS, false); say($('#dashMsg'), ''); loadHooks.forEach((fn) => fn()); }, failed);
}

function fillForms() {
  $$('[data-f]').forEach((el) => {
    const v = profile[el.dataset.f];
    if (el.type === 'checkbox') el.checked = v === true; else el.value = v == null ? '' : v;
  });
  renderNavRows(profile.navItems || []);
  renderContactRows(profile.contactLinks || []);
  fillHooks.forEach((fn) => fn());
}

function renderDashboard() {
  const filled = (...k) => k.some((x) => profile[x]);
  $('#sNav').textContent = (profile.navItems || []).length;
  $('#sHome').textContent = filled('heroGreeting', 'heroName', 'heroDescription') ? 'Filled in' : 'Empty';
  $('#sPhoto').textContent = profile.imageVersion ? 'Uploaded' : 'Not set';
  $('#sAbout').textContent = filled('aboutHeading', 'aboutSubtitle', 'aboutBody') ? 'Filled in' : 'Empty';
  $('#sContact').textContent = (profile.contactLinks || []).filter((l) => l.visible !== false).length;
  $('#sProjects').textContent = projects.length;
  $('#sTesti').textContent = testimonials.length;
  $('#sCerts').textContent = certificates.length;
  $('#sVisits').textContent = stats7 ? stats7.views : '–';
  $('#sUnread').textContent = messages.length ? messages.filter((m) => !m.read).length : (messages.loaded ? 0 : '–');
  $('#sOtp').textContent = secInfo ? (secInfo.emailReady ? 'On' : 'Off') : '–';
  $('#sTotp').textContent = secInfo ? (secInfo.totp ? 'On' : 'Off') : '–';
  const notes = [];
  if (secInfo && !secInfo.emailReady) notes.push(secInfo.mailConfigured ? 'No recovery email is set. Add ADMIN_EMAIL on the server, or use <b>Security → Change recovery email</b>.' : 'Email is not set up, so password recovery is unavailable. Add <code>RESEND_API_KEY</code> and <code>ADMIN_EMAIL</code> on the server to turn on password recovery (see README).');
  if (secInfo && !secInfo.totp) notes.push('Two-factor authentication is off. You can turn it on under <b>Security</b>.');
  if (profile.maintenanceOn) notes.push('<b>Maintenance mode is on.</b> Visitors see a maintenance page.');
  const box = $('#notices'); box.hidden = !notes.length;
  box.innerHTML = notes.map((n) => `<p class="hint" style="margin:.3rem 0">• ${n}</p>`).join('');
}

/* ---------- Menu and contact rows (drag to reorder) ---------- */
const GRIP = '<button type="button" class="grip" aria-label="Move up or down (drag, or press ↑ ↓)">⠿</button>';
function renderNavRows(items) {
  $('#navRows').innerHTML = items.map((it) => navRowHtml(it.label, it.href)).join('');
  $('#addNav').hidden = items.length >= 6;
  makeSortable($('#navRows'), '.nav-row');
}
const navRowHtml = (label = '', href = '') => `<div class="nav-row n">${GRIP}
    <input data-nl maxlength="30" placeholder="Label" aria-label="Menu label" value="${esc(label)}">
    <input data-nh placeholder="#about" aria-label="Menu link" list="linkHints" autocapitalize="none" value="${esc(href)}">
    <button type="button" class="btn btn-sm btn-danger" data-rmnav>Remove</button></div>`;
const readNavRows = () => $$('#navRows .nav-row').map((r) => ({ label: r.querySelector('[data-nl]').value, href: r.querySelector('[data-nh]').value }));
$('#addNav').onclick = () => {
  if (readNavRows().length >= 6) return;
  $('#navRows').insertAdjacentHTML('beforeend', navRowHtml());
  $('#addNav').hidden = readNavRows().length >= 6;
  $('#navRows .nav-row:last-child [data-nl]').focus();
};
$('#navRows').addEventListener('click', (e) => { const b = e.target.closest('[data-rmnav]'); if (b) { b.closest('.nav-row').remove(); $('#addNav').hidden = false; } });

const contactRowHtml = (l = {}) => `<div class="nav-row x">${GRIP}
    <input data-cl maxlength="30" placeholder="Platform" aria-label="Platform name" list="platformHints" value="${esc(l.label || '')}">
    <input data-ch placeholder="Link, email or phone" aria-label="Contact link" autocapitalize="none" value="${esc(l.href || '')}">
    <label class="inline-check"><input type="checkbox" data-cv ${l.visible === false ? '' : 'checked'}>Show</label>
    <button type="button" class="btn btn-sm btn-danger" data-rmcontact>Remove</button></div>`;
const readContactRows = () => $$('#contactRows .nav-row').map((r) => ({ label: r.querySelector('[data-cl]').value, href: r.querySelector('[data-ch]').value, visible: r.querySelector('[data-cv]').checked }));
function renderContactRows(items) {
  $('#contactRows').innerHTML = items.map(contactRowHtml).join('');
  $('#addContact').hidden = items.length >= 10;
  makeSortable($('#contactRows'), '.nav-row');
}
$('#addContact').onclick = () => {
  $('#contactRows').insertAdjacentHTML('beforeend', contactRowHtml());
  $('#addContact').hidden = readContactRows().length >= 10;
  $('#contactRows .nav-row:last-child [data-cl]').focus();
};
$('#contactRows').addEventListener('click', (e) => { const b = e.target.closest('[data-rmcontact]'); if (b) { b.closest('.nav-row').remove(); $('#addContact').hidden = false; } });

/* ---------- Save profile sections ---------- */
async function saveSection(name) {
  const box = document.querySelector(`[data-section="${name}"]`);
  const msg = box.querySelector('[data-msg]');
  const body = {};
  box.querySelectorAll('[data-f]').forEach((el) => { body[el.dataset.f] = el.type === 'checkbox' ? el.checked : el.value; });
  if (name === 'header') body.navItems = readNavRows();
  if (name === 'contact') body.contactLinks = readContactRows();
  if (name === 'site') body.languages = $$('[data-lang]').filter((c) => c.checked).map((c) => c.dataset.lang);
  say(msg, 'Saving…');
  try {
    profile = (await put('/api/profile', body)).profile;
    fillForms(); renderDashboard(); say(msg, 'Changes saved.', 'ok');
  } catch (e) { say(msg, e.message, 'err'); }
}
$$('[data-save]').forEach((b) => b.addEventListener('click', () => saveSection(b.dataset.save)));

/* ---------- Profile photo ---------- */
function renderPhoto() {
  const img = $('#photoPreview img'), none = $('#photoPreview .no-img');
  const has = !!profile.imageVersion;
  img.hidden = !has; none.hidden = has;
  if (has) img.src = '/api/image?v=' + encodeURIComponent(profile.imageVersion); else img.removeAttribute('src');
  $('#photoRemove').hidden = !has;
  $('#photoPick').textContent = has ? 'Replace photo' : 'Upload photo';
}

// Crops to a centred square and re-encodes as JPEG so uploads stay small and consistent.
async function prepareImage(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Choose a JPG, PNG or WebP image.');
  const img = await loadImage(file);
  const side = Math.min(img.naturalWidth, img.naturalHeight), SIZE = Math.min(720, side);
  const c = document.createElement('canvas'); c.width = c.height = SIZE;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, SIZE, SIZE);
  for (let q = 0.88; q >= 0.4; q -= 0.12) {
    const dataUrl = c.toDataURL('image/jpeg', q);
    if (dataUrl.length * 0.75 <= 450 * 1024) return dataUrl;
  }
  throw new Error('Image is too large. Choose a smaller one.');
}
async function loadImage(file) {
  const url = URL.createObjectURL(file);
  try {
    return await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('That image could not be read.')); i.src = url; });
  } finally { URL.revokeObjectURL(url); }
}

$('#photoPick').onclick = () => $('#photoFile').click();
$('#photoFile').addEventListener('change', async (e) => {
  const file = e.target.files[0]; e.target.value = '';
  if (!file) return;
  const msg = $('#photoMsg'); say(msg, 'Uploading…');
  try {
    const dataUrl = await prepareImage(file);
    profile = (await post('/api/image', { dataUrl })).profile;
    renderPhoto(); renderDashboard(); say(msg, 'Photo updated.', 'ok');
  } catch (err) { say(msg, err.message, 'err'); }
});
$('#photoRemove').onclick = (e) => armed(e.currentTarget, 'Remove', async () => {
  try { profile = (await api('/api/image', { method: 'DELETE' })).profile; renderPhoto(); renderDashboard(); say($('#photoMsg'), 'Photo removed.', 'ok'); }
  catch (err) { say($('#photoMsg'), err.message, 'err'); }
});
