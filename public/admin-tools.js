// Admin: appearance settings, live preview, backup / restore, history with undo, and the Security page.

/* ---------- Appearance: accent swatches and language checkboxes ---------- */
const SWATCHES = [['', 'Indigo (default)'], ['#8b5cf6', 'Violet'], ['#3b82f6', 'Blue'], ['#14b8a6', 'Teal'], ['#22c55e', 'Green'], ['#f59e0b', 'Amber'], ['#ec4899', 'Pink']];
function renderSwatches() {
  const cur = $('#f-accent').value, isPreset = SWATCHES.some(([v]) => v === cur);
  $('#swatches').innerHTML = SWATCHES.map(([v, n]) => `<button type="button" class="swatch" data-sw="${v}" aria-label="${n}" title="${n}" aria-pressed="${v === cur}" style="background:${v || 'linear-gradient(135deg,#4f5df5,#8b5cf6)'}"></button>`).join('')
    + `<label class="inline-check" title="Custom color"><input type="color" id="swCustom" value="${/^#[0-9a-f]{6}$/i.test(cur) ? cur : '#4f5df5'}" aria-label="Custom accent color">${isPreset ? '' : '<b>Custom</b>'}</label>`;
}
$('#swatches').addEventListener('click', (e) => { const b = e.target.closest('[data-sw]'); if (!b) return; $('#f-accent').value = b.dataset.sw; renderSwatches(); queuePreview(); });
$('#swatches').addEventListener('input', (e) => { if (e.target.id === 'swCustom') { $('#f-accent').value = e.target.value; $$('.swatch').forEach((s) => s.setAttribute('aria-pressed', 'false')); queuePreview(); } });
fillHooks.push(() => {
  renderSwatches();
  const langs = profile.languages && profile.languages.length ? profile.languages : ['en'];
  $$('[data-lang]').forEach((c) => { c.checked = langs.includes(c.dataset.lang); });
});

/* ---------- Live preview (shows unsaved form values) ---------- */
const normalizeHref = (v) => {
  v = String(v || '').trim();
  if (/^[^\s@/:?#]+@[^\s@/:?#]+\.[^\s@/:?#]+$/.test(v)) return 'mailto:' + v;
  if (/^\+?[\d\s().-]{6,}$/.test(v)) return 'tel:' + v.replace(/[^\d+]/g, '');
  return /^([a-z][a-z0-9+.-]*:|#|\/)/i.test(v) ? v : 'https://' + v;
};
function draftBundle() {
  const d = { ...profile };
  $$('[data-f]').forEach((el) => { d[el.dataset.f] = el.type === 'checkbox' ? el.checked : el.value; });
  d.navItems = readNavRows().filter((r) => r.label && r.href);
  d.contactLinks = readContactRows().filter((r) => r.label && r.href).map((r) => ({ ...r, href: normalizeHref(r.href) }));
  d.languages = $$('[data-lang]').filter((c) => c.checked).map((c) => c.dataset.lang);
  if (!d.languages.length) d.languages = ['en'];
  d.maintenanceOn = false; // the preview always shows the real site
  return {
    profile: d, projects: projects.filter((p) => p.status === 'published' || p.status === 'featured').sort((a, b) => (b.status === 'featured') - (a.status === 'featured')),
    testimonials: testimonials.filter((x) => x.visible !== false), certificates: certificates.filter((x) => x.visible !== false),
  };
}
let previewTimer = null, frameReady = false;
function pushPreview() {
  const f = $('#previewFrame');
  if (!frameReady || !f.contentWindow) return;
  f.contentWindow.postMessage({ type: 'preview', bundle: draftBundle() }, location.origin);
}
function queuePreview() { clearTimeout(previewTimer); previewTimer = setTimeout(pushPreview, 250); }
document.addEventListener('input', queuePreview);
document.addEventListener('change', queuePreview);
$('#previewFrame').addEventListener('load', () => { frameReady = $('#previewFrame').src.includes('preview=1'); setTimeout(pushPreview, 150); });
onView.preview = { enter() { const f = $('#previewFrame'); if (!f.src.includes('preview=1')) f.src = '/?preview=1'; else pushPreview(); } };
$$('.device-btns [data-w]').forEach((b) => b.addEventListener('click', () => {
  $('#frameWrap').style.width = b.dataset.w;
  $$('.device-btns [data-w]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
}));

/* ---------- Backup, restore, history ---------- */
$('#bkDownload').onclick = async (e) => {
  const b = e.currentTarget, msg = $('#bkMsg'); b.disabled = true; say(msg, 'Preparing…');
  try {
    const j = await api('/api/admin?a=backup' + ($('#bkFiles').checked ? '&files=1' : ''));
    const url = URL.createObjectURL(new Blob([JSON.stringify(j)], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `portfolio-backup-${new Date().toISOString().slice(0, 10)}.json` });
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
    say(msg, j.filesSkipped ? 'Downloaded without images (they are too large for one file).' : 'Backup downloaded.', 'ok');
  } catch (err) { say(msg, err.message, 'err'); }
  b.disabled = false;
};
let pendingBackup = null;
async function doRestore() {
  const msg = $('#rsMsg'); say(msg, 'Restoring…');
  try {
    await post('/api/admin?a=restore', { backup: pendingBackup, withFiles: !!pendingBackup.files });
    pendingBackup = null; $('#rsPick').textContent = 'Choose backup file';
    say(msg, 'Backup restored. You can undo it from History below.', 'ok'); loadAll(); loadHistory();
  } catch (err) { say(msg, err.message, 'err'); }
}
$('#rsPick').onclick = (e) => (pendingBackup ? armed(e.currentTarget, 'Restore this backup', doRestore) : $('#rsFile').click());
$('#rsFile').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const msg = $('#rsMsg');
  try {
    const b = JSON.parse(await f.text());
    if (b.format !== 'showcase-backup-v1') throw new Error('This is not a backup file from this site.');
    pendingBackup = b;
    say(msg, `Backup from ${new Date(b.at).toLocaleString()} loaded. Press the button twice to replace the current content.`);
    $('#rsPick').textContent = 'Restore this backup';
  } catch (err) { pendingBackup = null; say(msg, err instanceof SyntaxError ? 'That file could not be read.' : err.message, 'err'); }
});

async function loadHistory() {
  try {
    const { versions } = await api('/api/admin?a=versions');
    $('#histList').innerHTML = versions.length ? versions.map((v) => `<div class="glass item"><div class="item-main"><strong>${esc(v.label)}</strong><span>Before the change on ${fmtTime(v.t)}</span></div><div class="item-actions"><button class="btn btn-sm" data-undo="${esc(v.id)}">Restore this version</button></div></div>`).join('') : '<div class="glass empty"><strong>No history yet</strong>Versions appear after you save changes.</div>';
  } catch (e) { say($('#histMsg'), e.message, 'err'); }
}
$('#histList').addEventListener('click', (e) => {
  const b = e.target.closest('[data-undo]'); if (!b) return;
  armed(b, 'Restore this version', async () => {
    try { await post('/api/admin?a=undo', { id: b.dataset.undo }); say($('#histMsg'), 'Restored.', 'ok'); await loadAll(); loadHistory(); }
    catch (err) { say($('#histMsg'), err.message, 'err'); }
  });
});
onView.tools = { enter: loadHistory };
$('#reportNow').onclick = async (e) => {
  const b = e.currentTarget; b.disabled = true; say($('#reportMsg'), 'Sending…');
  try { await post('/api/admin?a=report', {}); say($('#reportMsg'), 'Report sent. Check your inbox.', 'ok'); } catch (err) { say($('#reportMsg'), err.message, 'err'); }
  b.disabled = false;
};

/* ---------- Security ---------- */
function askCode(message) {
  return new Promise((done) => {
    const wrap = document.createElement('div'); wrap.className = 'modal';
    wrap.innerHTML = `<div class="glass modal-card" role="dialog" aria-modal="true" aria-label="Verification" style="max-width:420px">
      <h3>Verify it’s you</h3><p class="hint" style="margin:.4rem 0 .8rem">${esc(message)}</p>
      <input class="code-input" inputmode="numeric" autocomplete="one-time-code" maxlength="11" aria-label="Verification code">
      <p class="msg err" role="alert"></p>
      <div class="actions"><button type="button" class="btn btn-grad" data-ok>Confirm</button><button type="button" class="btn" data-no>Cancel</button></div></div>`;
    document.body.appendChild(wrap);
    const input = $('input', wrap); input.focus();
    const close = (v) => { wrap.remove(); done(v); };
    $('[data-ok]', wrap).onclick = () => close(input.value.trim());
    $('[data-no]', wrap).onclick = () => close(null);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') close(input.value.trim()); if (e.key === 'Escape') close(null); });
  });
}

function renderSecurity() {
  const i = secInfo; if (!i) return;
  const row = (k, v) => `<tr><th scope="row">${k}</th><td>${v}</td></tr>`;
  $('#secSummary').innerHTML = row('Admin ID', esc(i.adminId)) + row('Recovery email', i.email ? esc(i.email) : '<span class="badge-pill warn">Not set</span>')
    + row('Email recovery and change codes', i.emailReady ? '<span class="badge-pill on">On</span>' : '<span class="badge-pill warn">Off</span> <small>needs an email sender and address</small>')
    + row('Two-factor (authenticator)', i.totp ? `<span class="badge-pill on">On</span> <small>${i.backupLeft} backup codes left</small>` : '<span class="badge-pill">Off</span>');
  $('#totpState').textContent = i.totp ? 'Two-factor is on. Sign-in needs your password and an authenticator code.' : 'Add an authenticator app as an extra step at sign-in.';
  $('#totpStart').hidden = i.totp || !$('#totpSetup').hidden; $('#totpOff').hidden = !i.totp; $('#totpDisable').hidden = !i.totp;
}

async function loadSecLog() {
  try {
    const { log } = await authCall({ action: 'log' });
    $('#secLog').innerHTML = log.length ? log.map((l) => `<tr><td>${fmtTime(l.t)}</td><td>${esc(l.type)}</td><td><span class="badge-pill ${l.ok ? 'on' : 'warn'}">${l.ok ? 'OK' : 'Failed'}</span></td><td>${esc(l.ip)}</td><td>${esc(l.note || '')}</td></tr>`).join('') : '<tr><td colspan="5"><small class="hint">Nothing recorded yet.</small></td></tr>';
  } catch (e) { say($('#secMsg'), e.message, 'err'); }
}
onView.security = { enter: () => { loadSecurityInfo(); loadSecLog(); } };

$('#logoutAll').onclick = (e) => armed(e.currentTarget, 'Sign out all devices', async () => {
  try { await authCall({ action: 'logout-all' }); logout('Signed out on all devices. Sign in again.'); } catch (err) { say($('#secMsg'), err.message, 'err'); }
});
$('#testMail').onclick = async (e) => {
  const b = e.currentTarget; b.disabled = true; say($('#secMsg'), 'Sending…');
  try { await authCall({ action: 'test-mail' }); say($('#secMsg'), 'Test email sent.', 'ok'); } catch (err) { say($('#secMsg'), err.message, 'err'); }
  b.disabled = false;
};

// Changing the ID, password or email: confirm the current password, then a code.
$$('[data-change]').forEach((btn) => btn.addEventListener('click', async () => {
  const kind = btn.dataset.change, box = btn.closest('[data-chg]'), msg = $('[data-msg]', box);
  const inputs = $$('input', box), value = inputs[0].value.trim(), current = inputs[1].value;
  btn.disabled = true; say(msg, '');
  try {
    let j = await authCall({ action: 'change-start', kind, value, current });
    if (!j.token) {
      const code = await askCode(j.step === 'otp' ? `We emailed a 6-digit code to ${j.hint}.` : 'Enter the code from your authenticator app.');
      if (!code) { say(msg, 'Cancelled.'); btn.disabled = false; return; }
      j = await authCall({ action: 'change-confirm', challenge: j.challenge, code });
    }
    if (j.token) { token = j.token; adminId = j.adminId; sessionStorage.setItem('admin_token', token); sessionStorage.setItem('admin_id', adminId); $('#who').textContent = 'Signed in as ' + adminId; }
    inputs.forEach((x) => { x.value = ''; });
    say(msg, kind === 'password' ? 'Password changed. Other devices were signed out.' : kind === 'id' ? 'Admin ID changed. Other devices were signed out.' : 'Recovery email changed.', 'ok');
    loadSecurityInfo(); loadSecLog();
  } catch (err) { say(msg, err.message, 'err'); }
  btn.disabled = false;
}));

$('#totpStart').onclick = async (e) => {
  const b = e.currentTarget; b.disabled = true; say($('#totpMsg'), '');
  try {
    const j = await authCall({ action: 'totp-setup' });
    $('#totpSecret').textContent = j.secret; $('#totpUri').href = j.uri; $('#totpSetup').hidden = false; $('#totpEnable').hidden = false; b.hidden = true; $('#totp-confirm').focus();
  } catch (err) { say($('#totpMsg'), err.message, 'err'); }
  b.disabled = false;
};
$('#totpEnable').onclick = async (e) => {
  const b = e.currentTarget; b.disabled = true;
  try {
    const j = await authCall({ action: 'totp-enable', code: $('#totp-confirm').value });
    $('#codesBox').innerHTML = j.backupCodes.map((c) => `<span>${esc(c)}</span>`).join(''); $('#totpCodes').hidden = false;
    $('#totpSetup').hidden = true; b.hidden = true; $('#totp-confirm').value = ''; say($('#totpMsg'), 'Two-factor is now on.', 'ok'); loadSecurityInfo();
  } catch (err) { say($('#totpMsg'), err.message, 'err'); }
  b.disabled = false;
};
$('#totpDisable').onclick = (e) => armed(e.currentTarget, 'Turn off 2FA', async () => {
  try { await authCall({ action: 'totp-disable', current: $('#totp-off-pw').value, code: $('#totp-off-code').value }); $('#totp-off-pw').value = ''; $('#totp-off-code').value = ''; $('#totpCodes').hidden = true; say($('#totpMsg'), 'Two-factor turned off.', 'ok'); loadSecurityInfo(); }
  catch (err) { say($('#totpMsg'), err.message, 'err'); }
});
