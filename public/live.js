// Notices admin edits within seconds and refreshes the page content without a reload.
(() => {
  if (/[?&]preview=1/.test(location.search)) return; // the admin preview is driven by the admin page itself
  const EVERY = 8000;
  let busy = false;
  async function check() {
    if (busy || document.hidden || !navigator.onLine || !window.site) return;
    busy = true;
    try {
      const { v } = await (await fetch('/api/track?v=1')).json();
      if (v > window.site.version) {
        const r = await fetch(`/api/profile?bundle=1&v=${v}`);
        if (r.ok) window.site.apply(await r.json());
      }
    } catch { /* offline or a hiccup: try again next time */ }
    busy = false;
  }
  setInterval(check, EVERY);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  window.addEventListener('online', check);
})();
