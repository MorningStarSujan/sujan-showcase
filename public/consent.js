// Cookie / consent banner. Choices live in this browser only; analytics and location stay off until allowed.
(() => {
  const KEY = 'consent';
  const T = (k) => window.i18n.t(k);
  const dnt = navigator.doNotTrack === '1' || navigator.globalPrivacyControl === true;
  const listeners = [];
  let state = null;
  try { state = JSON.parse(localStorage.getItem(KEY)); } catch { state = null; }
  if (state && state.v !== 1) state = null;

  const api = window.consent = {
    get decided() { return !!state; },
    get analytics() { return !!(state && state.a) && !dnt; },
    get location() { return !!(state && state.a && state.l) && !dnt; },
    get dnt() { return dnt; },
    onChange(fn) { listeners.push(fn); },
    open,
  };

  function save(next) {
    state = { v: 1, a: !!next.a, l: !!next.a && !!next.l, t: Date.now() };
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage unavailable */ }
    listeners.forEach((fn) => fn(state));
  }

  let box = null, lastFocus = null;
  const mk = (tag, attrs = {}, html = '') => { const e = document.createElement(tag); Object.assign(e, attrs); if (html) e.innerHTML = html; return e; };

  function build(startOpen) {
    box = mk('div', { className: 'consent glass', id: 'consent' });
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-labelledby', 'consentTitle');
    box.innerHTML = `
      <h2 id="consentTitle">${T('banner_title')}</h2>
      <p>${T('banner_text')}</p>
      ${dnt ? `<p class="consent-note">${T('dnt')}</p>` : ''}
      <div class="consent-opts" id="consentOpts" hidden>
        <label class="opt"><input type="checkbox" checked disabled><span><b>${T('cat_necessary')}</b><small>${T('cat_necessary_d')}</small></span></label>
        <label class="opt"><input type="checkbox" checked disabled><span><b>${T('cat_prefs')}</b><small>${T('cat_prefs_d')}</small></span></label>
        <label class="opt"><input type="checkbox" id="cAnalytics" ${state && state.a ? 'checked' : ''} ${dnt ? 'disabled' : ''}><span><b>${T('cat_analytics')}</b><small>${T('cat_analytics_d')}</small></span></label>
        <label class="opt"><input type="checkbox" id="cLoc" ${state && state.l ? 'checked' : ''} ${dnt ? 'disabled' : ''}><span><b>${T('cat_location')}</b><small>${T('cat_location_d')}</small></span></label>
        <p class="msg err" id="cMsg" role="alert"></p>
      </div>
      <div class="consent-actions">
        <button type="button" class="btn btn-sm btn-grad" id="cAll">${T('accept_all')}</button>
        <button type="button" class="btn btn-sm" id="cNone">${T('reject')}</button>
        <button type="button" class="btn btn-sm" id="cCustom" aria-expanded="false">${T('customize')}</button>
        <button type="button" class="btn btn-sm btn-grad" id="cSave" hidden>${T('save_choices')}</button>
      </div>`;
    document.body.appendChild(box);
    const $ = (s) => box.querySelector(s);
    const close = () => { box.remove(); box = null; if (lastFocus && lastFocus.focus) lastFocus.focus(); };
    const showOpts = () => { $('#consentOpts').hidden = false; $('#cSave').hidden = false; $('#cCustom').setAttribute('aria-expanded', 'true'); };

    $('#cAll').onclick = () => { save({ a: !dnt, l: false }); close(); };
    $('#cNone').onclick = () => { save({ a: false, l: false }); close(); };
    $('#cCustom').onclick = showOpts;
    $('#cSave').onclick = async () => {
      let wantLoc = $('#cLoc').checked && $('#cAnalytics').checked;
      if (wantLoc && !(state && state.l)) { // ask the browser only now, because the visitor just switched it on
        const ok = await new Promise((done) => (navigator.geolocation ? navigator.geolocation.getCurrentPosition(() => done(true), () => done(false), { timeout: 10000, maximumAge: 600000 }) : done(false)));
        if (!ok) { $('#cLoc').checked = false; $('#cMsg').textContent = T('loc_denied'); wantLoc = false; }
      }
      save({ a: $('#cAnalytics').checked, l: wantLoc });
      if (!$('#cMsg').textContent) close();
    };
    box.addEventListener('keydown', (e) => { if (e.key === 'Escape' && state) close(); });
    if (startOpen) showOpts();
    (startOpen ? $('#cAnalytics') : $('#cAll')).focus({ preventScroll: true });
  }

  function open(startOpen = true) {
    if (box) return;
    lastFocus = document.activeElement;
    build(startOpen);
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (!state) open(false);
    document.addEventListener('click', (e) => { if (e.target.closest('[data-cookie-settings]')) { e.preventDefault(); open(true); } });
  });
})();
