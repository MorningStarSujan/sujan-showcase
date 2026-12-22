// Admin: drag-and-drop ordering, projects, testimonials, certificates, and the image library with its picker.

/* ---------- Sortable lists (mouse, touch and keyboard) ---------- */
function makeSortable(container, itemSel, onReorder) {
  container._onReorder = onReorder || container._onReorder;
  if (container._sortable) return;
  container._sortable = true;
  // Listeners live on the document while dragging: moving a row in the DOM would drop pointer capture.
  container.addEventListener('pointerdown', (e) => {
    const grip = e.target.closest('.grip'); if (!grip || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const dragEl = grip.closest(itemSel); if (!dragEl) return;
    e.preventDefault();
    dragEl.classList.add('dragging');
    const move = (ev) => {
      // Keep long lists reachable: scroll the page while the pointer is near the top or bottom edge.
      if (ev.clientY < 70) window.scrollBy(0, -14); else if (ev.clientY > window.innerHeight - 70) window.scrollBy(0, 14);
      const others = [...container.querySelectorAll(itemSel)].filter((i) => i !== dragEl);
      const after = others.find((i) => { const r = i.getBoundingClientRect(); return ev.clientY < r.top + r.height / 2; });
      if (after) { if (dragEl.nextElementSibling !== after) container.insertBefore(dragEl, after); }
      else if (container.lastElementChild !== dragEl) container.appendChild(dragEl);
    };
    const end = () => {
      document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', end); document.removeEventListener('pointercancel', end);
      dragEl.classList.remove('dragging');
      if (container._onReorder) container._onReorder();
    };
    document.addEventListener('pointermove', move); document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
  });
  container.addEventListener('keydown', (e) => {
    const grip = e.target.closest('.grip');
    if (!grip || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    const item = grip.closest(itemSel), sib = e.key === 'ArrowUp' ? item.previousElementSibling : item.nextElementSibling;
    if (!sib || !sib.matches(itemSel)) return;
    if (e.key === 'ArrowUp') container.insertBefore(item, sib); else container.insertBefore(sib, item);
    grip.focus();
    if (container._onReorder) container._onReorder();
  });
}
const idsIn = (box, sel) => $$(sel, box).map((el) => el.dataset.id);
const statusLabel = { published: 'Published', featured: 'Featured', draft: 'Draft', hidden: 'Hidden' };

/* ---------- Projects ---------- */
const thumbHtml = (id) => (id ? `<img class="thumb" src="/api/image?id=${encodeURIComponent(id)}&s=1" alt="" loading="lazy">` : '');
function renderList() {
  $('#count').textContent = `Projects (${projects.length})`;
  $('#list').innerHTML = projects.length ? projects.map((p) => `
    <div class="glass item" data-id="${esc(p.id)}">
      <div class="item-lead">
        <button type="button" class="grip" aria-label="Move ${esc(p.title)} (drag, or press ↑ ↓)">⠿</button>
        ${thumbHtml(p.screenshot)}
        <div class="item-main"><strong>${esc(p.title)}</strong>
          <span><span class="badge-pill ${p.status === 'published' || p.status === 'featured' ? 'on' : ''}">${statusLabel[p.status] || 'Published'}</span> ${esc(p.type)} · ${esc(p.url)}</span>
          ${(p.tags || []).length ? `<span>${esc(p.tags.join(', '))}</span>` : ''}</div>
      </div>
      <div class="item-actions">
        <button class="btn btn-sm" data-edit="${esc(p.id)}">Edit</button>
        <button class="btn btn-sm btn-danger" data-del="${esc(p.id)}">Delete</button>
      </div>
    </div>`).join('') : '<div class="glass empty"><strong>No projects yet</strong>Add your first one with the form.</div>';
  makeSortable($('#list'), '.item', async () => {
    const order = idsIn($('#list'), '.item');
    projects.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    try { await put('/api/projects', { order }); say($('#msg'), 'Order saved.', 'ok'); } catch (e) { say($('#msg'), e.message, 'err'); }
  });
}

const projectFields = () => ({ title: $('#title').value, url: $('#url').value, type: $('#type').value, description: $('#desc').value, details: $('#details').value, tags: $('#tags').value, status: $('#status').value, screenshot: $('#screenshot').value });
function resetForm() {
  editing = null; ['#title', '#url', '#desc', '#details', '#tags', '#screenshot'].forEach((s) => ($(s).value = ''));
  $('#type').value = 'Website'; $('#status').value = 'published'; $('#formTitle').textContent = 'Add project';
  $('#save').textContent = 'Add project'; $('#cancel').hidden = true; renderPickers();
}
async function save() {
  const body = projectFields();
  say($('#msg'), 'Saving…');
  try {
    if (editing) {
      const { project } = await put('/api/projects?id=' + editing, body);
      projects = projects.map((p) => (p.id === project.id ? project : p));
    } else {
      const { project } = await post('/api/projects', body);
      projects = [project, ...projects];
    }
    say($('#msg'), editing ? 'Changes saved.' : 'Project added.', 'ok');
    resetForm(); renderList(); renderDashboard();
  } catch (e) { say($('#msg'), e.message, 'err'); }
}
$('#save').onclick = save;
$('#cancel').onclick = resetForm;
$('#list').addEventListener('click', async (e) => {
  const ed = e.target.closest('[data-edit]'), del = e.target.closest('[data-del]');
  if (ed) {
    const p = projects.find((x) => x.id === ed.dataset.edit); if (!p) return;
    editing = p.id; $('#title').value = p.title; $('#url').value = p.url; $('#type').value = p.type; $('#desc').value = p.description;
    $('#details').value = p.details || ''; $('#tags').value = (p.tags || []).join(', '); $('#status').value = p.status || 'published'; $('#screenshot').value = p.screenshot || '';
    $('#formTitle').textContent = 'Edit project'; $('#save').textContent = 'Save changes'; $('#cancel').hidden = false; renderPickers();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  if (del) armed(del, 'Delete', async () => {
    try { await api('/api/projects?id=' + del.dataset.del, { method: 'DELETE' }); projects = projects.filter((p) => p.id !== del.dataset.del); renderList(); renderDashboard(); }
    catch (err) { say($('#msg'), err.message, 'err'); }
  });
});

/* ---------- Testimonials and certificates (one engine, two configurations) ---------- */
const ITEM_CFG = {
  testimonials: {
    form: '#testiForm', list: '#testiList', count: '#testiCount', noun: 'testimonial',
    fields: [{ k: 'name', l: 'Name', max: 60 }, { k: 'role', l: 'Role or company', max: 80 }, { k: 'text', l: 'Testimonial', t: 'textarea', max: 500 }, { k: 'image', l: 'Photo (optional)', t: 'image' }, { k: 'visible', l: 'Show on the site', t: 'check' }],
    line: (x) => [x.name, x.role].filter(Boolean).join(' · '), sub: (x) => x.text,
  },
  certificates: {
    form: '#certForm', list: '#certList', count: '#certCount', noun: 'certificate',
    fields: [{ k: 'title', l: 'Title', max: 100 }, { k: 'issuer', l: 'Issued by', max: 80 }, { k: 'date', l: 'Date', max: 30 }, { k: 'url', l: 'Verification link', ph: 'https://' }, { k: 'image', l: 'Image (optional)', t: 'image' }, { k: 'pdf', l: 'Certificate PDF (optional, up to 500 KB)', t: 'pdf' }, { k: 'visible', l: 'Show on the site', t: 'check' }],
    line: (x) => x.title, sub: (x) => [x.issuer, x.date].filter(Boolean).join(' · '),
  },
};
const itemEditing = { testimonials: null, certificates: null };
const getItems_ = (type) => (type === 'testimonials' ? testimonials : certificates);
const setItems_ = (type, l) => { if (type === 'testimonials') testimonials = l; else certificates = l; };

function buildItemForm(type) {
  const c = ITEM_CFG[type];
  $(c.form).innerHTML = `<h3 data-title>Add ${c.noun}</h3>` + c.fields.map((f) => {
    const id = `it-${type}-${f.k}`;
    if (f.t === 'textarea') return `<div class="field"><label for="${id}">${f.l}</label><textarea id="${id}" maxlength="${f.max}"></textarea></div>`;
    if (f.t === 'image') return `<div class="field"><label>${f.l}</label><input type="hidden" id="${id}"><div class="picker" data-picker="#${id}" data-kind="image"></div></div>`;
    if (f.t === 'pdf') return `<div class="field"><label>${f.l}</label><input type="hidden" id="${id}"><div class="picker" data-picker="#${id}" data-kind="pdf"></div></div>`;
    if (f.t === 'check') return `<div class="field"><label><input type="checkbox" id="${id}" checked>${f.l}</label></div>`;
    return `<div class="field"><label for="${id}">${f.l}</label><input id="${id}" maxlength="${f.max || 300}" ${f.ph ? `placeholder="${f.ph}"` : ''} autocapitalize="none"></div>`;
  }).join('') + `<div class="actions"><button type="button" class="btn btn-primary" data-item-save="${type}">Add ${c.noun}</button><button type="button" class="btn" data-item-cancel="${type}" hidden>Cancel edit</button></div><p class="msg" role="status"></p>`;
}
const itemValues = (type) => Object.fromEntries(ITEM_CFG[type].fields.map((f) => { const el = $(`#it-${type}-${f.k}`); return [f.k, f.t === 'check' ? el.checked : el.value]; }));
function itemReset(type) {
  const c = ITEM_CFG[type]; itemEditing[type] = null;
  c.fields.forEach((f) => { const el = $(`#it-${type}-${f.k}`); if (f.t === 'check') el.checked = true; else el.value = ''; });
  $(`${c.form} [data-title]`).textContent = `Add ${c.noun}`;
  $(`[data-item-save="${type}"]`).textContent = `Add ${c.noun}`; $(`[data-item-cancel="${type}"]`).hidden = true; renderPickers();
}
function renderItems(type) {
  const c = ITEM_CFG[type], list = getItems_(type);
  if (!$(`${c.form} [data-title]`)) buildItemForm(type);
  $(c.count).textContent = `${c.noun[0].toUpperCase() + c.noun.slice(1)}s (${list.length})`;
  $(c.list).innerHTML = list.length ? list.map((x) => `
    <div class="glass item" data-id="${esc(x.id)}">
      <div class="item-lead">
        <button type="button" class="grip" aria-label="Move (drag, or press ↑ ↓)">⠿</button>${thumbHtml(x.image)}
        <div class="item-main"><strong>${esc(c.line(x))}</strong><span><span class="badge-pill ${x.visible !== false ? 'on' : ''}">${x.visible !== false ? 'Shown' : 'Hidden'}</span> ${esc(c.sub(x))}</span></div>
      </div>
      <div class="item-actions"><button class="btn btn-sm" data-iedit="${esc(x.id)}" data-type="${type}">Edit</button><button class="btn btn-sm btn-danger" data-idel="${esc(x.id)}" data-type="${type}">Delete</button></div>
    </div>`).join('') : `<div class="glass empty"><strong>No ${c.noun}s yet</strong>Add one with the form.</div>`;
  makeSortable($(c.list), '.item', async () => {
    const order = idsIn($(c.list), '.item');
    setItems_(type, getItems_(type).slice().sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)));
    try { await put(`/api/items?type=${type}`, { order }); } catch (e) { say($(`${c.form} .msg`), e.message, 'err'); }
  });
  renderPickers();
}
document.addEventListener('click', async (e) => {
  const sv = e.target.closest('[data-item-save]'), cn = e.target.closest('[data-item-cancel]'), ed = e.target.closest('[data-iedit]'), dl = e.target.closest('[data-idel]');
  if (sv) {
    const type = sv.dataset.itemSave, c = ITEM_CFG[type], msg = $(`${c.form} .msg`); say(msg, 'Saving…');
    try {
      if (itemEditing[type]) { const { item } = await put(`/api/items?type=${type}&id=${itemEditing[type]}`, itemValues(type)); setItems_(type, getItems_(type).map((x) => (x.id === item.id ? item : x))); }
      else { const { item } = await post(`/api/items?type=${type}`, itemValues(type)); setItems_(type, [...getItems_(type), item]); }
      itemReset(type); renderItems(type); renderDashboard(); say($(`${c.form} .msg`), 'Saved.', 'ok');
    } catch (err) { say(msg, err.message, 'err'); }
  }
  if (cn) itemReset(cn.dataset.itemCancel);
  if (ed) {
    const type = ed.dataset.type, x = getItems_(type).find((i) => i.id === ed.dataset.iedit); if (!x) return;
    itemEditing[type] = x.id;
    ITEM_CFG[type].fields.forEach((f) => { const el = $(`#it-${type}-${f.k}`); if (f.t === 'check') el.checked = x[f.k] !== false; else el.value = x[f.k] || ''; });
    $(`${ITEM_CFG[type].form} [data-title]`).textContent = `Edit ${ITEM_CFG[type].noun}`; $(`[data-item-save="${type}"]`).textContent = 'Save changes'; $(`[data-item-cancel="${type}"]`).hidden = false;
    renderPickers(); window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  if (dl) armed(dl, 'Delete', async () => {
    const type = dl.dataset.type;
    try { await api(`/api/items?type=${type}&id=${dl.dataset.idel}`, { method: 'DELETE' }); setItems_(type, getItems_(type).filter((i) => i.id !== dl.dataset.idel)); renderItems(type); renderDashboard(); }
    catch (err) { say($(`${ITEM_CFG[type].form} .msg`), err.message, 'err'); }
  });
});

/* ---------- Image library ---------- */
let files = [], filesLoaded = false;
async function loadFiles(force) {
  if (filesLoaded && !force) return files;
  files = (await api('/api/image?list=1')).files; filesLoaded = true; return files;
}

// Resizes in the browser and converts to WebP (JPEG where WebP is unavailable): the lightweight copy is what gets stored.
function canvasData(img, max, quality) {
  const ratio = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * ratio); c.height = Math.round(img.naturalHeight * ratio);
  const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height);
  let url = c.toDataURL('image/webp', quality);
  if (!url.startsWith('data:image/webp')) url = c.toDataURL('image/jpeg', quality);
  return url;
}
async function prepareLibraryImage(file) {
  const img = await loadImage(file);
  let full = '';
  for (let max = 1600, q = 0.82; max >= 700; max -= 300, q -= 0.06) { full = canvasData(img, max, q); if (full.length * 0.75 <= 450 * 1024) break; }
  if (full.length * 0.75 > 450 * 1024) throw new Error('That image is too large even after shrinking. Choose a smaller one.');
  return { dataUrl: full, thumbUrl: canvasData(img, 480, 0.75) };
}
const readAsDataUrl = (file) => new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => bad(new Error('Could not read that file.')); r.readAsDataURL(file); });

async function uploadToLibrary(file, msgEl) {
  say(msgEl, 'Uploading…');
  try {
    let body;
    if (file.type === 'application/pdf') {
      if (file.size > 500 * 1024) throw new Error('The PDF is larger than 500 KB. Compress it or use a link instead.');
      body = { kind: 'library', name: file.name, dataUrl: await readAsDataUrl(file) };
    } else if (/^image\/(jpeg|png|webp)$/.test(file.type)) {
      body = { kind: 'library', name: file.name, ...(await prepareLibraryImage(file)) };
    } else throw new Error('Choose a JPG, PNG, WebP or PDF file.');
    const j = await post('/api/image', body);
    files = j.files; filesLoaded = true; say(msgEl, 'Uploaded.', 'ok');
    return j.file;
  } catch (e) { say(msgEl, e.message, 'err'); return null; }
}

const fileCell = (f, pick) => `<div class="glass lib-item ${pick ? 'pick' : ''}" data-fid="${esc(f.id)}" ${pick ? 'tabindex="0" role="button"' : ''}>
  ${f.mime === 'application/pdf' ? '<div class="doc-ico">PDF</div>' : `<img src="/api/image?id=${encodeURIComponent(f.id)}&s=1" alt="" loading="lazy">`}
  <small>${esc(f.name)} · ${Math.round(f.size / 1024)} KB</small>
  ${pick ? '' : `<button type="button" class="btn btn-sm btn-danger" data-fdel="${esc(f.id)}">Delete</button>`}</div>`;
function renderLibrary() {
  $('#libGrid').innerHTML = files.length ? files.map((f) => fileCell(f, false)).join('') : '<div class="empty" style="grid-column:1/-1"><strong>No files yet</strong>Upload an image or PDF.</div>';
}
onView.library = { enter: async () => { try { await loadFiles(true); renderLibrary(); } catch (e) { say($('#libMsg'), e.message, 'err'); } } };
$('#libUpload').onclick = () => $('#libFile').click();
$('#libFile').addEventListener('change', async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f && await uploadToLibrary(f, $('#libMsg'))) renderLibrary(); });
$('#libGrid').addEventListener('click', (e) => {
  const d = e.target.closest('[data-fdel]'); if (!d) return;
  armed(d, 'Delete', async () => { try { files = (await api('/api/image?id=' + d.dataset.fdel, { method: 'DELETE' })).files; renderLibrary(); say($('#libMsg'), 'Deleted. Anything that used it will no longer show it.', 'ok'); } catch (err) { say($('#libMsg'), err.message, 'err'); } });
});

/* ---------- Picker: choose or upload a file for a field ---------- */
const pickerInput = (el) => (el.dataset.picker.startsWith('#') ? $(el.dataset.picker) : $(`[data-f="${el.dataset.picker}"]`));
function renderPickers() {
  $$('.picker').forEach((el) => {
    const input = pickerInput(el); if (!input) return;
    const id = input.value, kind = el.dataset.kind;
    const f = files.find((x) => x.id === id);
    el.innerHTML = `${id ? (kind === 'pdf' ? `<span class="badge-pill on">PDF selected</span> <small>${esc(f ? f.name : id)}</small>` : `<img class="thumb" src="/api/image?id=${encodeURIComponent(id)}&s=1" alt="">`) : '<small class="hint">Nothing selected</small>'}
      <button type="button" class="btn btn-sm" data-pick>${id ? 'Change' : 'Choose or upload'}</button>${id ? '<button type="button" class="btn btn-sm" data-unpick>Clear</button>' : ''}`;
  });
}
fillHooks.push(async () => { try { await loadFiles(); } catch { /* the library loads when opened */ } renderPickers(); });

function openLibraryModal(kind) {
  return new Promise(async (done) => {
    const wrap = document.createElement('div'); wrap.className = 'modal';
    wrap.innerHTML = `<div class="glass modal-card" role="dialog" aria-modal="true" aria-label="Choose a file">
      <div class="modal-head"><h3>${kind === 'pdf' ? 'Choose a PDF' : 'Choose an image'}</h3><button type="button" class="btn btn-sm" data-close>Close</button></div>
      <div class="actions" style="margin:0 0 1rem"><button type="button" class="btn btn-grad btn-sm" data-up>Upload new</button><input type="file" hidden accept="${kind === 'pdf' ? 'application/pdf' : 'image/jpeg,image/png,image/webp'}"></div>
      <p class="msg" role="status"></p><div class="lib-grid"></div></div>`;
    document.body.appendChild(wrap);
    const grid = $('.lib-grid', wrap), msg = $('.msg', wrap), input = $('input', wrap);
    const close = (v) => { wrap.remove(); done(v); };
    const paint = () => {
      const list = files.filter((f) => (kind === 'pdf' ? f.mime === 'application/pdf' : f.mime !== 'application/pdf'));
      grid.innerHTML = list.length ? list.map((f) => fileCell(f, true)).join('') : '<div class="empty" style="grid-column:1/-1">Nothing here yet. Upload a file.</div>';
    };
    try { await loadFiles(true); } catch (e) { say(msg, e.message, 'err'); }
    paint();
    wrap.addEventListener('click', (e) => { if (e.target === wrap || e.target.closest('[data-close]')) close(null); const c = e.target.closest('[data-fid]'); if (c) close(c.dataset.fid); });
    wrap.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(null); if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset.fid) { e.preventDefault(); close(e.target.dataset.fid); } });
    $('[data-up]', wrap).onclick = () => input.click();
    input.onchange = async () => { const f = input.files[0]; input.value = ''; if (!f) return; const up = await uploadToLibrary(f, msg); if (up) close(up.id); };
  });
}
document.addEventListener('click', async (e) => {
  const pick = e.target.closest('[data-pick]'), un = e.target.closest('[data-unpick]');
  const host = (pick || un) && (pick || un).closest('.picker'); if (!host) return;
  const input = pickerInput(host);
  if (un) { input.value = ''; renderPickers(); input.dispatchEvent(new Event('input', { bubbles: true })); return; }
  const id = await openLibraryModal(host.dataset.kind);
  if (id) { input.value = id; renderPickers(); input.dispatchEvent(new Event('input', { bubbles: true })); }
});
