// Project list: search, type filter, technology tags, featured items, screenshots and detail pages.
const TYPES = ['All', 'Website', 'App', 'Game', 'Other'];
let all = [], type = 'All', tag = '', query = '';

function renderChips() {
  $('#chips').innerHTML = TYPES.map((x) => `<button class="chip" aria-pressed="${x === type}" data-t="${x}">${esc(t(x === 'All' ? 'all' : x))}</button>`).join('');
  const tags = [...new Set(all.flatMap((p) => p.tags || []))].sort((a, b) => a.localeCompare(b));
  const box = $('#tagChips');
  box.hidden = !tags.length;
  box.innerHTML = tags.map((x) => `<button class="chip chip-tag" aria-pressed="${x === tag}" data-tag="${esc(x)}">${esc(x)}</button>`).join('');
}

function render() {
  const q = query.toLowerCase();
  const list = all.filter((p) =>
    (type === 'All' || p.type === type) && (!tag || (p.tags || []).includes(tag)) &&
    (!q || (p.title + ' ' + p.description + ' ' + (p.tags || []).join(' ')).toLowerCase().includes(q)));
  if (!list.length) {
    $('#grid').innerHTML = `<div class="glass empty"><strong>${esc(t(all.length ? 'no_match' : 'no_projects'))}</strong>${esc(t(all.length ? 'try_other' : 'check_back'))}</div>`;
    return;
  }
  $('#grid').innerHTML = list.map((p) => `
    <article class="glass card reveal${p.status === 'featured' ? ' is-featured' : ''}">
      ${p.screenshot ? `<a class="shot" href="/project/${esc(p.slug)}" tabindex="-1" aria-hidden="true"><img src="${fileUrl(p.screenshot, true)}" alt="" loading="lazy" decoding="async" width="480" height="300"></a>` : ''}
      <div class="card-head">
        <div class="icon"><img src="${faviconUrl(p.url)}" alt="" loading="lazy" width="26" height="26" data-fb="${esc((p.title[0] || '•').toUpperCase())}"></div>
        <div><h3>${esc(p.title)}</h3><span class="badge">${esc(t(p.type))} · ${esc(hostOf(p.url))}</span></div>
        ${p.status === 'featured' ? `<span class="star" title="${esc(t('featured'))}" aria-label="${esc(t('featured'))}">★</span>` : ''}
      </div>
      ${p.description ? `<p>${esc(p.description)}</p>` : '<p></p>'}
      ${(p.tags || []).length ? `<ul class="tags">${p.tags.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      <div class="card-actions">
        <a class="btn btn-primary" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer" data-track="click" data-k="project:${esc(p.id)}">${esc(t('open_project'))}</a>
        <a class="btn" href="/project/${esc(p.slug)}">${esc(t('details'))}</a>
      </div>
    </article>`).join('');
  reveal($('#grid'));
}

$('#chips').addEventListener('click', (e) => {
  const b = e.target.closest('.chip'); if (!b) return;
  type = b.dataset.t; renderChips(); render();
});
$('#tagChips').addEventListener('click', (e) => {
  const b = e.target.closest('.chip'); if (!b) return;
  tag = tag === b.dataset.tag ? '' : b.dataset.tag; renderChips(); render();
});
$('#q').addEventListener('input', (e) => { query = e.target.value; render(); });
document.addEventListener('langchange', () => { renderChips(); render(); });

// Called by profile.js so projects appear together with the rest of the page.
function setProjects(list) {
  all = list;
  if (tag && !all.some((p) => (p.tags || []).includes(tag))) tag = '';
  renderChips(); render();
}
setFooterYear();
