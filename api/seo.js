// Server-rendered entry pages: home, project pages and policies (with SEO / social tags), plus sitemap, robots and manifest.
const fs = require('fs');
const path = require('path');
const { getPublicBundle, EMPTY_PROFILE } = require('./_lib');
const { defaults, render, TITLES, esc } = require('./_m/policies');
const accentCss = require('../public/accent.js');

const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
const origin = (req) => `${req.headers['x-forwarded-proto'] || 'https'}://${req.headers['x-forwarded-host'] || req.headers.host}`;
// JSON placed inside a <script> tag must not be able to close it.
const safeJson = (o) => JSON.stringify(o).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
const clip = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

function metaTags({ title, description, url, image, type = 'website', noindex }) {
  const t = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(description)}">`,
    `<link rel="canonical" href="${esc(url)}">`,
    `<meta property="og:type" content="${type}">`,
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(description)}">`,
    `<meta property="og:url" content="${esc(url)}">`,
    `<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">`,
    `<meta name="twitter:title" content="${esc(title)}">`,
    `<meta name="twitter:description" content="${esc(description)}">`,
  ];
  if (image) t.push(`<meta property="og:image" content="${esc(image)}">`, `<meta name="twitter:image" content="${esc(image)}">`);
  if (noindex) t.push('<meta name="robots" content="noindex">');
  return t.join('\n');
}

const brandOf = (p) => p.brand || p.heroName || 'Portfolio';
const imageUrl = (req, id) => (id ? `${origin(req)}/api/image?id=${encodeURIComponent(id)}` : '');

function fill(tpl, { lang, meta, accent, boot }) {
  return tpl.replace('<!--LANG-->', esc(lang || 'en')).replace('<!--META-->', meta)
    .replace('<!--ACCENT-->', accent ? `<style id="accent">${accent}</style>` : '')
    .replace('<!--BOOT-->', boot ? `<script type="application/json" id="boot">${safeJson(boot)}</script>` : '');
}

function send(res, status, html, cache) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', cache);
  return res.status(status).send(html);
}
const notFound = (res) => send(res, 404, read('public/404.html'), 'public, s-maxage=60');

module.exports = async (req, res) => {
  const f = req.query.f, base = origin(req);
  try {
    if (f === 'robots') {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Cache-Control', 'public, s-maxage=3600');
      return res.status(200).send(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\n\nSitemap: ${base}/sitemap.xml\n`);
    }

    if (f === 'home') {
      const tpl = read('templates/index.html');
      let bundle = null;
      try { bundle = await getPublicBundle(); } catch { /* the page still loads and fetches its data itself */ }
      const p = bundle ? bundle.profile : EMPTY_PROFILE;
      const preview = !!req.query.preview;
      if (p.maintenanceOn && !preview) {
        res.setHeader('Retry-After', '3600');
        const msg = p.maintenanceMessage || 'The site is being updated. Please check back soon.';
        return send(res, 503, read('templates/maintenance.html').replace('<!--MSG-->', esc(msg)).replace('<!--TITLE-->', esc(brandOf(p))), 'no-store');
      }
      const title = p.seoTitle || brandOf(p);
      const desc = p.seoDescription || clip(p.heroDescription || p.aboutBody, 160) || 'Projects, skills and contact details.';
      const image = imageUrl(req, p.seoImageId) || (p.imageVersion ? `${base}/api/image?v=${p.imageVersion}` : '');
      const html = fill(tpl, { lang: p.defaultLang, meta: metaTags({ title, description: desc, url: base + '/', image, noindex: preview }), accent: accentCss(p.accent), boot: bundle });
      return send(res, 200, html, preview ? 'no-store' : 'public, s-maxage=10, stale-while-revalidate=60');
    }

    if (f === 'project') {
      const bundle = await getPublicBundle();
      const proj = bundle.projects.find((x) => x.slug === req.query.slug);
      if (!proj) return notFound(res);
      const p = bundle.profile;
      const title = `${proj.title} – ${brandOf(p)}`;
      const html = fill(read('templates/project.html'), {
        lang: p.defaultLang, accent: accentCss(p.accent),
        meta: metaTags({ title, description: clip(proj.description || proj.details, 160), url: `${base}/project/${proj.slug}`, image: imageUrl(req, proj.screenshot) || imageUrl(req, p.seoImageId), type: 'article' }),
        boot: { profile: p, project: proj, v: bundle.v },
      });
      return send(res, 200, html, 'public, s-maxage=10, stale-while-revalidate=60');
    }

    if (f === 'policy') {
      const doc = req.query.doc;
      if (!TITLES[doc]) return notFound(res);
      const bundle = await getPublicBundle(), p = bundle.profile;
      const custom = p[{ privacy: 'policyPrivacy', terms: 'policyTerms', cookies: 'policyCookies' }[doc]];
      const body = render(custom || defaults(p.policyOwner || p.heroName, p.policyEmail)[doc]);
      const html = fill(read('templates/policy.html'), {
        lang: p.defaultLang, accent: accentCss(p.accent), boot: { profile: p, v: bundle.v },
        meta: metaTags({ title: `${TITLES[doc]} – ${brandOf(p)}`, description: `${TITLES[doc]} for ${brandOf(p)}`, url: `${base}/${doc}` }),
      }).replace('<!--BODY-->', body).replace(/<!--TITLE-->/g, esc(TITLES[doc]));
      return send(res, 200, html, 'public, s-maxage=60, stale-while-revalidate=300');
    }

    if (f === 'sitemap') {
      const { projects } = await getPublicBundle();
      const urls = ['/', '/privacy', '/terms', '/cookies', ...projects.map((x) => `/project/${x.slug}`)];
      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.setHeader('Cache-Control', 'public, s-maxage=3600');
      return res.status(200).send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${esc(base + u)}</loc></url>`).join('\n')}\n</urlset>\n`);
    }

    if (f === 'manifest') {
      let p = EMPTY_PROFILE;
      try { p = (await getPublicBundle()).profile; } catch { /* defaults */ }
      const name = brandOf(p);
      res.setHeader('Content-Type', 'application/manifest+json');
      res.setHeader('Cache-Control', 'public, s-maxage=3600');
      return res.status(200).send(JSON.stringify({
        name, short_name: clip(name, 12), start_url: '/', scope: '/', display: 'standalone',
        background_color: '#0c0e16', theme_color: p.accent || '#0c0e16', description: p.seoDescription || undefined,
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' }, { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }],
      }));
    }
    return notFound(res);
  } catch (e) {
    console.error(e);
    return send(res, 500, '<!doctype html><meta charset="utf-8"><title>Error</title><p>Something went wrong. Please try again.</p>', 'no-store');
  }
};
