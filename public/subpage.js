// Project detail and policy pages: header, language, footer and the project view.
(() => {
  const boot = (() => { try { return JSON.parse(document.getElementById('boot').textContent); } catch { return { profile: {} }; } })();
  const p = boot.profile || {};
  const page = document.body.dataset.page;

  function renderProject() {
    const x = boot.project, view = $('#projectView');
    if (!x) return;
    const body = document.createElement('div'); richText(body, x.details || x.description);
    view.innerHTML = `
      <a class="back" href="/">${esc(t('back'))}</a>
      <article class="glass project-detail">
        ${x.screenshot ? `<img class="detail-shot" src="${fileUrl(x.screenshot)}" alt="" decoding="async" fetchpriority="high">` : ''}
        <div class="detail-body">
          <h1>${esc(x.title)}${x.status === 'featured' ? ` <span class="star" aria-label="${esc(t('featured'))}">★</span>` : ''}</h1>
          <p class="badge">${esc(t(x.type))} · ${esc(hostOf(x.url))}</p>
          ${(x.tags || []).length ? `<ul class="tags">${x.tags.map((g) => `<li>${esc(g)}</li>`).join('')}</ul>` : ''}
          <div class="detail-text about-body"></div>
          <p><a class="btn btn-grad" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer" data-track="click" data-k="project:${esc(x.id)}">${esc(t('visit'))}</a></p>
        </div>
      </article>`;
    view.querySelector('.detail-text').replaceChildren(...body.children);
  }

  function paint() {
    const brand = $('#brand'); brand.textContent = p.brand || p.heroName || t('home');
    if (page === 'project') renderProject();
    window.i18n.apply(); syncLangSelect();
  }

  window.i18n.configure(p.languages, p.defaultLang);
  setAnimations(p.animationsOn); setFooterYear();
  if (window.siteTheme) window.siteTheme.setDefault(p.defaultTheme);
  if (window.analytics) window.analytics.setEnabled(p.analyticsOn);
  paint();
  document.addEventListener('langchange', paint);
})();
