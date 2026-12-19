// Sends anonymous events to our own server, only after the visitor allowed analytics.
(() => {
  const preview = /[?&]preview=1/.test(location.search) || window.self !== window.top;
  let enabled = true; // the site owner can switch analytics off for everyone
  const sent = new Set();

  function post(body) {
    const data = JSON.stringify({ ...body, consent: true });
    if (navigator.sendBeacon && navigator.sendBeacon('/api/track', new Blob([data], { type: 'application/json' }))) return;
    fetch('/api/track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: data, keepalive: true }).catch(() => {});
  }

  const ok = () => enabled && !preview && window.consent && window.consent.analytics;

  async function position() {
    if (!window.consent.location || !navigator.geolocation) return null;
    try { // never prompts here: only reads a permission that was already granted
      const st = navigator.permissions && await navigator.permissions.query({ name: 'geolocation' });
      if (!st || st.state !== 'granted') return null;
    } catch { return null; }
    return new Promise((done) => navigator.geolocation.getCurrentPosition((p) => done({ lat: p.coords.latitude, lon: p.coords.longitude }), () => done(null), { timeout: 8000, maximumAge: 600000 }));
  }

  async function view(page) {
    if (!ok() || sent.has(page)) return;
    sent.add(page);
    post({ t: 'view', k: page, loc: await position() });
  }

  window.analytics = {
    setEnabled(v) { enabled = v !== false; },
    view,
    event(t, k) { if (ok()) post({ t, k }); },
  };

  // Clicks on anything marked data-track="click|download" data-k="..."
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-track]');
    if (el) window.analytics.event(el.dataset.track, el.dataset.k);
  });
  document.addEventListener('DOMContentLoaded', () => {
    const page = document.body.dataset.page || 'home';
    view(page);
    window.consent.onChange(async () => {
      if (!sent.has(page)) return view(page);
      // Location was switched on after this visit was already counted: record the position without counting again.
      const loc = ok() && await position();
      if (loc) post({ t: 'loc', k: page, loc });
    });
  });
})();
