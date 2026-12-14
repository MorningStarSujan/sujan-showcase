const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TYPES = ['All', 'Website', 'App', 'Game', 'Other'];
let all = [], type = 'All', query = '';

$('#y').textContent = new Date().getFullYear();

function host(u) { try { return new URL(u).hostname; } catch { return ''; } }

function render() {
  const q = query.toLowerCase();
  const list = all.filter((p) =>
    (type === 'All' || p.type === type) &&
    (!q || (p.title + ' ' + p.description).toLowerCase().includes(q)));
  if (!list.length) {
    $('#grid').innerHTML = `<div class="glass empty"><strong>${all.length ? 'No matches' : 'No projects yet'}</strong>${all.length ? 'Try a different search or filter.' : 'Check back soon.'}</div>`;
    return;
  }
  $('#grid').innerHTML = list.map((p) => `
    <article class="glass card">
      <div class="card-head">
        <div class="icon"><img src="https://www.google.com/s2/favicons?domain=${esc(host(p.url))}&sz=64" alt="" loading="lazy" onerror="this.replaceWith(document.createTextNode('${esc(p.title[0] || '•').toUpperCase()}'))"></div>
        <div><h3>${esc(p.title)}</h3><span class="badge">${esc(p.type)} · ${esc(host(p.url))}</span></div>
      </div>
      ${p.description ? `<p>${esc(p.description)}</p>` : '<p></p>'}
      <a class="btn btn-primary" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">Open project</a>
    </article>`).join('');
}

function renderChips() {
  $('#chips').innerHTML = TYPES.map((t) => `<button class="chip" aria-pressed="${t === type}" data-t="${t}">${t}</button>`).join('');
}

$('#chips').addEventListener('click', (e) => {
  const b = e.target.closest('.chip'); if (!b) return;
  type = b.dataset.t; renderChips(); render();
});
$('#q').addEventListener('input', (e) => { query = e.target.value; render(); });

(async () => {
  renderChips();
  try {
    const r = await fetch('/api/projects');
    const j = await r.json();
    all = j.projects || [];
  } catch { all = []; }
  render();
})();
