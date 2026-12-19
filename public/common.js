// Helpers shared by every public page.
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const t = (k) => window.i18n.t(k);
const fileUrl = (id, thumb) => `/api/image?id=${encodeURIComponent(id)}${thumb ? '&s=1' : ''}`;
const hostOf = (u) => { try { return new URL(u).hostname; } catch { return ''; } };
const faviconUrl = (u) => { const h = hostOf(u).replace(/^www\./, ''); return h ? `/api/image?favicon=${encodeURIComponent(h)}` : ''; };

// Paragraphs split on blank lines; **text** is bold. Input is escaped first, so it is safe.
function richText(el, text) {
  el.replaceChildren();
  String(text || '').split(/\n{2,}/).map((x) => x.trim()).filter(Boolean).forEach((para) => {
    const p = document.createElement('p');
    p.innerHTML = esc(para).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>');
    el.appendChild(p);
  });
  return el.children.length > 0;
}

// Images that fail to load (for example a missing favicon) become a letter, without inline handlers.
document.addEventListener('error', (e) => {
  const img = e.target;
  if (img && img.tagName === 'IMG' && img.dataset.fb !== undefined) img.replaceWith(document.createTextNode(img.dataset.fb));
}, true);

/* ---------- Language selector ---------- */
function syncLangSelect() {
  const sel = $('#langSelect'); if (!sel) return;
  const langs = window.i18n.enabled;
  sel.hidden = langs.length < 2;
  sel.innerHTML = langs.map((l) => `<option value="${l}">${esc(window.i18n.names[l] || l)}</option>`).join('');
  sel.value = window.i18n.lang;
}
document.addEventListener('DOMContentLoaded', () => {
  const sel = $('#langSelect');
  if (sel) sel.addEventListener('change', () => window.i18n.set(sel.value));
});
document.addEventListener('langchange', syncLangSelect);

/* ---------- Animations (scroll reveal) ---------- */
const calmMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let revealer = null;
function setAnimations(on) {
  document.documentElement.classList.toggle('anim', on !== false && !calmMotion.matches);
}
function reveal(root = document) {
  const items = [...root.querySelectorAll('.reveal:not(.in)')];
  if (!items.length) return;
  if (!document.documentElement.classList.contains('anim') || !('IntersectionObserver' in window)) { items.forEach((i) => i.classList.add('in')); return; }
  revealer = revealer || new IntersectionObserver((entries) => entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); revealer.unobserve(en.target); } }), { threshold: 0.12 });
  items.forEach((i) => revealer.observe(i));
}

/* ---------- Accent color (live updates and preview; the server renders it for first paint) ---------- */
function setAccent(hex) {
  let st = document.getElementById('accent');
  const css = window.accentCss ? window.accentCss(hex) : '';
  if (!css) { if (st) st.remove(); return; }
  if (!st) { st = document.createElement('style'); st.id = 'accent'; document.head.appendChild(st); }
  st.textContent = css;
}

function setFooterYear() { const y = $('#y'); if (y) y.textContent = new Date().getFullYear(); }
