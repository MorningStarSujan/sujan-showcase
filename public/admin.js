const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let token = sessionStorage.getItem('admin_token') || '';
let projects = [], editing = null;

function say(el, text, kind) { el.textContent = text || ''; el.className = 'msg ' + (kind || ''); }

async function api(path, opts = {}) {
  const r = await fetch(path, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
  });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== '/api/login' && token) logout('Session expired. Sign in again.');
  if (!r.ok) throw new Error(j.error || 'Request failed.');
  return j;
}

function show(loggedIn) {
  $('#login').hidden = loggedIn; $('#dash').hidden = !loggedIn; $('#logout').hidden = !loggedIn;
}

function logout(note) {
  token = ''; sessionStorage.removeItem('admin_token'); show(false); say($('#loginMsg'), note, 'err');
}

async function login() {
  say($('#loginMsg'), '');
  try {
    const j = await api('/api/login', { method: 'POST', body: JSON.stringify({ password: $('#pw').value }) });
    token = j.token; sessionStorage.setItem('admin_token', token); $('#pw').value = '';
    show(true); load();
  } catch (e) { say($('#loginMsg'), e.message, 'err'); }
}

async function load() {
  try { projects = (await api('/api/projects')).projects; renderList(); }
  catch (e) { say($('#msg'), e.message, 'err'); }
}

function renderList() {
  $('#count').textContent = `Projects (${projects.length})`;
  $('#list').innerHTML = projects.length ? projects.map((p) => `
    <div class="glass item">
      <div class="item-main"><strong>${esc(p.title)}</strong><span>${esc(p.type)} · ${esc(p.url)}</span></div>
      <div class="item-actions">
        <button class="btn btn-sm" data-edit="${p.id}">Edit</button>
        <button class="btn btn-sm btn-danger" data-del="${p.id}">Delete</button>
      </div>
    </div>`).join('') : '<div class="glass empty"><strong>No projects yet</strong>Add your first one with the form.</div>';
}

function resetForm() {
  editing = null; ['#title', '#url', '#desc'].forEach((s) => ($(s).value = ''));
  $('#type').value = 'Website'; $('#formTitle').textContent = 'Add project';
  $('#save').textContent = 'Add project'; $('#cancel').hidden = true;
}

async function save() {
  const body = JSON.stringify({ title: $('#title').value, url: $('#url').value, type: $('#type').value, description: $('#desc').value });
  say($('#msg'), '');
  try {
    if (editing) await api('/api/projects?id=' + editing, { method: 'PUT', body });
    else await api('/api/projects', { method: 'POST', body });
    say($('#msg'), editing ? 'Changes saved.' : 'Project added.', 'ok');
    resetForm(); load();
  } catch (e) { say($('#msg'), e.message, 'err'); }
}

$('#signin').onclick = login;
$('#pw').addEventListener('keydown', (e) => e.key === 'Enter' && login());
$('#logout').onclick = () => logout();
$('#save').onclick = save;
$('#cancel').onclick = resetForm;

$('#list').addEventListener('click', async (e) => {
  const ed = e.target.closest('[data-edit]'), del = e.target.closest('[data-del]');
  if (ed) {
    const p = projects.find((x) => x.id === ed.dataset.edit); if (!p) return;
    editing = p.id; $('#title').value = p.title; $('#url').value = p.url;
    $('#type').value = p.type; $('#desc').value = p.description;
    $('#formTitle').textContent = 'Edit project'; $('#save').textContent = 'Save changes'; $('#cancel').hidden = false;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  if (del) {
    if (del.dataset.armed !== '1') { del.dataset.armed = '1'; del.textContent = 'Confirm?'; setTimeout(() => { del.dataset.armed = ''; del.textContent = 'Delete'; }, 3000); return; }
    try { await api('/api/projects?id=' + del.dataset.del, { method: 'DELETE' }); load(); }
    catch (err) { say($('#msg'), err.message, 'err'); }
  }
});

if (token) { show(true); load(); } else show(false);
