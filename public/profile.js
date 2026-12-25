// Renders the admin-managed header, intro, about and all other sections from one data bundle.
(() => {
  const setText = (el, text) => { el.textContent = text || ''; el.hidden = !text; return !!text; };

  function setLink(a, href) {
    a.href = href;
    if (/^https?:\/\//i.test(href)) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
    else { a.removeAttribute('target'); a.removeAttribute('rel'); }
  }

  function renderHeader(p) {
    const hasBrand = setText($('#brand'), p.brand);
    document.title = p.seoTitle || (hasBrand ? p.brand : document.title);

    const nav = $('#nav'), toggle = $('#navToggle');
    nav.replaceChildren();
    const items = [...(p.navItems || [])];
    // The contact item sits beside Projects, unless the admin already added their own #contact link.
    if (contactVisible(p) && p.contactNavLabel && !items.some((it) => it.href === '#contact')) {
      const at = items.findIndex((it) => it.href === '#projects');
      items.splice(at < 0 ? items.length : at + 1, 0, { label: p.contactNavLabel, href: '#contact' });
    }
    items.forEach((it) => {
      const a = document.createElement('a');
      a.textContent = it.label; setLink(a, it.href);
      nav.appendChild(a);
    });
    const hasNav = nav.children.length > 0;
    nav.hidden = !hasNav; toggle.hidden = !hasNav;
    if (hasNav) { // shown only inside the mobile sidebar
      const close = document.createElement('button');
      close.type = 'button'; close.className = 'nav-close'; close.textContent = '×';
      close.setAttribute('aria-label', 'Close');
      nav.prepend(close);
    }

    // The admin entry point is always reachable; with no label it shows just the lock icon.
    const link = $('#adminLink');
    $('#adminLabel').textContent = p.adminLoginLabel || '';
    link.setAttribute('aria-label', p.adminLoginLabel || 'Admin'); // stays named even when the label is hidden on small screens
  }

  function renderImages(p) {
    const has = !!p.imageVersion;
    document.querySelectorAll('[data-avatar]').forEach((wrap) => {
      const img = wrap.querySelector('img');
      const section = wrap.closest('section');
      const setPhoto = (on) => { wrap.hidden = !on; section.classList.toggle('no-photo', !on); };
      if (!has) { img.removeAttribute('src'); setPhoto(false); return; }
      img.onerror = () => setPhoto(false);
      img.alt = p.imageAlt || '';
      img.src = '/api/image?v=' + encodeURIComponent(p.imageVersion);
      setPhoto(true);
    });
  }

  function renderIntro(p) {
    const g = setText($('#heroGreeting'), p.heroGreeting);
    const n = setText($('#heroName'), p.heroName);
    $('#heroTitle').hidden = !(g || n);
    setText($('#heroDesc'), p.heroDescription);

    const cta = $('#heroCta');
    cta.replaceChildren();
    const add = (label, href, extra = {}) => {
      const a = document.createElement('a');
      a.className = 'btn btn-grad'; a.textContent = label; setLink(a, href);
      Object.assign(a.dataset, extra); cta.appendChild(a); return a;
    };
    [[p.primaryLabel, p.primaryHref], [p.secondaryLabel, p.secondaryHref]].forEach(([label, href]) => { if (label && href) add(label, href); });
    if (contactVisible(p) && p.heroContactLabel && ![p.primaryHref, p.secondaryHref].includes('#contact')) add(p.heroContactLabel, '#contact');
    if (p.resumeFileId || p.resumeUrl) {
      const a = add(p.resumeLabel || t('resume'), p.resumeFileId ? `${fileUrl(p.resumeFileId)}&dl=1` : p.resumeUrl, { track: 'download', k: 'resume' });
      if (p.resumeFileId) { a.removeAttribute('target'); a.setAttribute('download', ''); }
      a.classList.add('resume-btn');
      if (!p.resumeLabel) a.dataset.i18n = 'resume';
    }
    cta.hidden = cta.children.length === 0;
    $('#home').hidden = !(!$('#heroTitle').hidden || !$('#heroDesc').hidden || !cta.hidden || p.imageVersion);
  }

  function renderAbout(p) {
    const h = setText($('#aboutHeading'), p.aboutHeading);
    const s = setText($('#aboutSub'), p.aboutSubtitle);
    const b = richText($('#aboutBody'), p.aboutBody);
    $('#about').hidden = !(h || s || b || p.imageVersion);
  }

  /* ---------- About auto-scroll: runs only while in view, and yields to the visitor ---------- */
  const box = $('#aboutScroll');
  const SPEED = 18, IDLE_MS = 4000; // pixels per second; wait after the visitor's last action
  let autoScroll = false, inView = false, hovering = false, holdUntil = 0, pos = 0, last = 0, frame = 0;

  function tick(now) {
    const dt = last ? Math.min(now - last, 100) : 0;
    last = now;
    if (hovering || document.activeElement === box || now < holdUntil) pos = box.scrollTop;
    else {
      pos = Math.min(pos + (SPEED * dt) / 1000, box.scrollHeight - box.clientHeight);
      box.scrollTop = pos;
    }
    frame = requestAnimationFrame(tick);
  }
  function syncScroll() {
    const run = autoScroll && inView && !calmMotion.matches;
    if (run && !frame) { pos = box.scrollTop; last = 0; holdUntil = performance.now() + 1500; frame = requestAnimationFrame(tick); }
    if (!run && frame) { cancelAnimationFrame(frame); frame = 0; }
  }
  const hold = () => { holdUntil = performance.now() + IDLE_MS; };
  ['wheel', 'touchstart', 'touchmove', 'touchend', 'pointerdown', 'keydown'].forEach((ev) => box.addEventListener(ev, hold, { passive: true }));
  box.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') hovering = true; });
  box.addEventListener('pointerleave', () => { hovering = false; });
  new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; syncScroll(); }, { threshold: 0.4 }).observe(box);
  calmMotion.addEventListener('change', () => { setAnimations(current && current.profile.animationsOn); syncScroll(); });

  /* ---------- Applying data ---------- */
  const CACHE = 'showcase_cache';
  let current = null, shown = '';

  function apply(next) {
    const merged = { ...(current || { profile: {}, projects: [], testimonials: [], certificates: [], v: 0 }), ...next };
    const snapshot = JSON.stringify(merged);
    if (snapshot === shown) return; // nothing changed, so leave scroll positions alone
    const first = !shown;
    shown = snapshot; current = merged;
    const p = merged.profile || {};
    window.i18n.configure(p.languages, p.defaultLang);
    setAnimations(p.animationsOn);
    window.scrollers?.setEnabled(p.animationsOn);
    setAccent(p.accent);
    renderAll();
    $('#loading').hidden = true;
    $('#content').hidden = false;
    autoScroll = p.aboutAutoScroll !== false;
    syncScroll();
    if (window.analytics) window.analytics.setEnabled(p.analyticsOn);
    if (window.siteTheme) window.siteTheme.setDefault(p.defaultTheme);
    // Sections did not exist when the browser first tried to jump to the #link.
    if (first && location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }

  function renderAll() {
    const { profile: p, projects, testimonials, certificates } = current;
    renderHeader(p); renderIntro(p); renderAbout(p); renderImages(p);
    setProjects(projects || []);
    renderTestimonials(testimonials || [], p);
    renderCertificates(certificates || [], p);
    renderContact(p);
    window.i18n.apply();
    syncLangSelect();
    reveal();
  }
  document.addEventListener('langchange', () => { if (current) { renderAll(); } });

  window.site = {
    apply(bundle) {
      apply(bundle);
      try { localStorage.setItem(CACHE, JSON.stringify(current)); } catch { /* storage unavailable */ }
    },
    get version() { return current ? current.v : 0; },
  };

  async function init() {
    // The server embeds the data in the page, so there is normally nothing to wait for.
    const bootEl = document.getElementById('boot');
    if (bootEl) { try { window.site.apply(JSON.parse(bootEl.textContent)); return; } catch { /* fall through */ } }
    let cached = null;
    try { cached = JSON.parse(localStorage.getItem(CACHE)); } catch { /* no usable copy */ }
    if (cached) apply(cached);
    try {
      const r = await fetch('/api/profile?bundle=1', { signal: AbortSignal.timeout ? AbortSignal.timeout(10000) : undefined });
      if (!r.ok) throw new Error('failed');
      window.site.apply(await r.json());
    } catch {
      if (!current) { $('#loading').textContent = t('no_projects'); } // nothing saved and the network is down
    }
  }

  // Admin live preview: the admin page sends unsaved changes to this frame.
  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data || e.data.type !== 'preview') return;
    const b = e.data.bundle || {};
    apply({ ...(b.profile ? { profile: { ...(current ? current.profile : {}), ...b.profile } } : {}), ...(b.projects ? { projects: b.projects } : {}), ...(b.testimonials ? { testimonials: b.testimonials } : {}), ...(b.certificates ? { certificates: b.certificates } : {}) });
  });

  /* ---------- Menu ---------- */
  const nav = $('#nav'), toggle = $('#navToggle');
  const backdrop = $('#navBackdrop');
  const setNav = (open) => {
    nav.classList.toggle('open', open);
    document.documentElement.classList.toggle('nav-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    if (backdrop) backdrop.hidden = !open;
  };
  const closeNav = () => setNav(false);
  const dismissNav = () => { closeNav(); toggle.focus(); };
  toggle.addEventListener('click', () => {
    setNav(!nav.classList.contains('open'));
    const first = nav.querySelector('.nav-close');
    if (nav.classList.contains('open') && first) first.focus();
  });
  nav.addEventListener('click', (e) => { if (e.target.closest('.nav-close')) dismissNav(); else if (e.target.closest('a')) closeNav(); });
  if (backdrop) backdrop.addEventListener('click', dismissNav);
  document.addEventListener('keydown', (e) => {
    if (!nav.classList.contains('open')) return;
    if (e.key === 'Escape') return dismissNav();
    if (e.key !== 'Tab') return;
    const items = [...nav.querySelectorAll('button, a')], first = items[0], last = items[items.length - 1];
    if (e.shiftKey && (document.activeElement === first || !nav.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (document.activeElement === last || !nav.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
  });
  window.addEventListener('resize', () => { if (window.innerWidth > 720) closeNav(); });

  /* ---------- Content protection (a deterrent only) ---------- */
  ['contextmenu', 'dragstart'].forEach((type) => document.addEventListener(type, (e) => {
    if (e.target.closest('img')) e.preventDefault();
  }));

  init();
})();
