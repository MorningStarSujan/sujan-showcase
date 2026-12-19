// Sets the theme before the page paints. Visitor's choice first, then the admin default, then the device.
(() => {
  const root = document.documentElement;
  const device = window.matchMedia('(prefers-color-scheme: dark)');
  const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const write = (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } };
  let choice = read('theme'), siteDefault = read('theme_default');

  const icon = (d) => `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const SUN = icon('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>');
  const MOON = icon('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>');

  function apply() {
    const wanted = choice || siteDefault;
    const theme = wanted === 'light' || wanted === 'dark' ? wanted : device.matches ? 'dark' : 'light';
    root.dataset.theme = theme;
    const b = document.getElementById('themeToggle');
    if (!b) return;
    const T = window.i18n ? window.i18n.t : (k) => ({ theme_to_light: 'Switch to light mode', theme_to_dark: 'Switch to dark mode' }[k]);
    const label = theme === 'dark' ? T('theme_to_light') : T('theme_to_dark');
    b.innerHTML = theme === 'dark' ? SUN : MOON;
    b.setAttribute('aria-label', label); b.title = label;
  }

  window.siteTheme = {
    setDefault(v) { siteDefault = v || 'system'; write('theme_default', siteDefault); apply(); },
  };
  apply();
  device.addEventListener('change', apply);
  document.addEventListener('langchange', apply);
  document.addEventListener('DOMContentLoaded', () => {
    apply();
    document.getElementById('themeToggle')?.addEventListener('click', () => {
      choice = root.dataset.theme === 'dark' ? 'light' : 'dark';
      write('theme', choice); apply();
    });
  });
})();
