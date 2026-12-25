// Admin: inbox with new-message notifications, analytics and the dashboard numbers.

/* ---------- Dashboard data ---------- */
async function loadSecurityInfo() { try { secInfo = await authCall({ action: 'me' }); } catch { /* shown as unknown */ } renderDashboard(); renderSecurity && renderSecurity(); }
async function loadStats7() { try { stats7 = await api('/api/track?stats=7'); } catch { /* shown as unknown */ } renderDashboard(); }
loadHooks.push(() => { loadSecurityInfo(); loadStats7(); loadMessages(); });

/* ---------- Inbox ---------- */
function updateBadge() {
  const n = messages.filter((m) => !m.read).length, b = $('#inboxBadge');
  b.hidden = !n; b.textContent = n;
}
async function loadMessages() {
  try { messages = (await api('/api/contact')).messages; messages.loaded = true; } catch { return false; }
  renderInbox(); updateBadge(); renderDashboard();
  return true;
}
function renderInbox() {
  $('#inboxList').innerHTML = messages.length ? messages.map((m) => `
    <article class="glass msg-item ${m.read ? '' : 'unread'}" data-id="${esc(m.id)}">
      <header><span><b>${esc(m.name)}</b> · ${esc(m.email)}${m.country && m.country !== 'ZZ' ? ' · ' + esc(m.country) : ''}</span><time>${fmtTime(m.t)}</time></header>
      <p>${esc(m.message)}</p>
      <div class="item-actions">
        <a class="btn btn-sm btn-grad" href="mailto:${esc(m.email)}?subject=${encodeURIComponent('Re: your message')}">Reply</a>
        <button class="btn btn-sm" data-read="${m.read ? '0' : '1'}">${m.read ? 'Mark unread' : 'Mark read'}</button>
        <button class="btn btn-sm btn-danger" data-mdel>Delete</button>
      </div>
    </article>`).join('') : '<div class="glass empty"><strong>No messages yet</strong>Messages sent from the contact form appear here.</div>';
}
$('#inboxList').addEventListener('click', async (e) => {
  const card = e.target.closest('.msg-item'); if (!card) return;
  const id = card.dataset.id, rd = e.target.closest('[data-read]'), del = e.target.closest('[data-mdel]');
  try {
    if (rd) messages = (await put('/api/contact?id=' + id, { read: rd.dataset.read === '1' })).messages;
    else if (del) return armed(del, 'Delete', async () => { messages = (await api('/api/contact?id=' + id, { method: 'DELETE' })).messages; messages.loaded = true; renderInbox(); updateBadge(); renderDashboard(); });
    else return;
    messages.loaded = true; renderInbox(); updateBadge(); renderDashboard();
  } catch (err) { alert(err.message); }
});
onView.inbox = { enter: loadMessages };

/* ---------- Analytics ---------- */
const regionName = (() => { try { const d = new Intl.DisplayNames(['en'], { type: 'region' }); return (c) => (c === 'ZZ' ? 'Unknown' : d.of(c) || c); } catch { return (c) => c; } })();
function bars(el, entries, label = (k) => k) {
  const top = Object.entries(entries).sort((a, b) => b[1] - a[1]).slice(0, 8), max = top[0] ? top[0][1] : 1;
  el.innerHTML = top.length ? top.map(([k, v]) => `<div class="bar"><span title="${esc(label(k))}">${esc(label(k))}</span><i style="width:${Math.max(3, (v / max) * 100)}%"></i><b>${v}</b></div>`).join('') : '<small class="hint">No data yet.</small>';
}
async function loadAnalytics() {
  const n = Number($('#rangeSel').value) || 7;
  try {
    const [s, v] = await Promise.all([api('/api/track?stats=' + n), api('/api/track?visits=1')]);
    if (n === 7) { stats7 = s; renderDashboard(); }
    $('#anStats').innerHTML = [['Visits', s.views], ['Unique visitors', s.uniques], ['Résumé downloads', s.downloads], ['Countries', Object.keys(s.countries).length]]
      .map(([l, x]) => `<div class="glass stat" style="cursor:default"><span>${l}</span><b>${x}</b></div>`).join('');
    const max = Math.max(1, ...s.days.map((d) => d.views));
    $('#spark').innerHTML = s.days.map((d) => `<i style="height:${Math.max(3, (d.views / max) * 100)}%" title="${d.d}: ${d.views} visits, ${d.uniques} unique"></i>`).join('');
    bars($('#barCountries'), s.countries, regionName);
    bars($('#barDevices'), s.devices, (k) => k[0].toUpperCase() + k.slice(1));
    bars($('#barProjects'), s.projects, (id) => (projects.find((p) => p.id === id) || {}).title || id);
    bars($('#barContacts'), s.contacts);
    $('#visitRows').innerHTML = v.visits.length ? v.visits.map((x) => `<tr><td>${fmtTime(x.t)}</td>
      <td>${esc([x.city, x.region, regionName(x.country)].filter(Boolean).join(', '))}</td><td>${esc(x.device)}</td><td>${esc(x.page)}</td>
      <td>${x.lat != null ? `<a href="https://www.openstreetmap.org/?mlat=${x.lat}&mlon=${x.lon}#map=12/${x.lat}/${x.lon}" target="_blank" rel="noopener noreferrer">${x.lat}, ${x.lon}</a>` : '–'}</td></tr>`).join('')
      : '<tr><td colspan="5"><small class="hint">No visits recorded yet. Visits appear once a visitor accepts analytics.</small></td></tr>';
  } catch (e) { $('#anStats').innerHTML = `<p class="msg err">${esc(e.message)}</p>`; }
}
$('#rangeSel').onchange = loadAnalytics;
onView.analytics = { enter: loadAnalytics };

/* ---------- Real-time message notifications ---------- */
// A very small check every few seconds (serverless hosting has no permanent connection).
let pollTimer = null, polling = false, lastMsgAt = null;
const baseTitle = document.title;
function showUnread() {
  const n = messages.filter((m) => !m.read).length;
  document.title = n ? `(${n}) ${baseTitle}` : baseTitle;
}
function toast(text) {
  let box = $('#toasts');
  if (!box) { box = Object.assign(document.createElement('div'), { id: 'toasts' }); box.setAttribute('role', 'status'); document.body.appendChild(box); }
  const b = Object.assign(document.createElement('button'), { type: 'button', className: 'glass toast', textContent: text });
  b.onclick = () => { go('inbox'); b.remove(); };
  box.appendChild(b); setTimeout(() => b.remove(), 8000);
}
async function deviceNotify(text) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const opts = { body: text, icon: '/icons/icon-192.png', tag: 'portfolio-message', renotify: true };
  try {
    const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
    if (reg) await reg.showNotification('New message', opts); else new Notification('New message', opts);
  } catch { /* the on-screen notice is still shown */ }
}
async function checkMessages() {
  if (polling || !token) return;
  polling = true;
  try {
    const { t } = await api('/api/contact?latest=1');
    if (lastMsgAt === null) lastMsgAt = t;
    else if (t > lastMsgAt) {
      const since = lastMsgAt;
      if (!await loadMessages()) throw new Error('retry'); // keep the old marker so the alert is not lost
      const fresh = messages.filter((m) => m.t > since);
      if (fresh.length) {
        const text = fresh.length === 1 ? `New message from ${fresh[0].name}` : `${fresh.length} new messages`;
        toast(text); deviceNotify(text);
      }
      lastMsgAt = t;
    }
    showUnread();
  } catch { /* try again next tick */ }
  polling = false;
}
function schedule() {
  clearTimeout(pollTimer);
  pollTimer = setTimeout(async () => { await checkMessages(); if (pollTimer) schedule(); }, document.hidden ? 20000 : 5000);
}
function startPolling() { if (pollTimer) return; checkMessages(); schedule(); }
function stopPolling() { clearTimeout(pollTimer); pollTimer = null; lastMsgAt = null; document.title = baseTitle; const box = $('#toasts'); if (box) box.remove(); }
document.addEventListener('visibilitychange', () => { if (!pollTimer) return; if (!document.hidden) checkMessages(); schedule(); });

function notifyState() {
  const ok = 'Notification' in window, p = ok ? Notification.permission : '';
  $('#notifyBtn').hidden = !ok || p !== 'default';
  $('#notifyState').textContent = !ok ? 'This browser shows on-screen notices only.' : p === 'granted' ? 'Device notifications are on while this admin page is open.' : p === 'denied' ? 'Notifications are blocked in your browser settings.' : '';
}
if (navigator.serviceWorker && 'Notification' in window && Notification.permission === 'granted') navigator.serviceWorker.register('/sw.js').catch(() => {});
$('#notifyBtn').onclick = async () => {
  if (navigator.serviceWorker) navigator.serviceWorker.register('/sw.js').catch(() => {});
  await Notification.requestPermission(); notifyState();
};
notifyState();
