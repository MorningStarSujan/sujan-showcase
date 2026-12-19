// Registers the offline-capable service worker and shows a note while offline.
(() => {
  const note = document.getElementById('offlineNote');
  const sync = () => { if (note) note.hidden = navigator.onLine; };
  window.addEventListener('online', sync); window.addEventListener('offline', sync); sync();
  const preview = /[?&]preview=1/.test(location.search) || window.self !== window.top;
  if ('serviceWorker' in navigator && !preview) {
    window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
  }
})();
