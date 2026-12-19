const { getProfile, saveProfile, getPublicBundle, guard, activity, sendError } = require('./_lib');

const TEXT_LIMITS = {
  brand: 60, adminLoginLabel: 30,
  heroGreeting: 60, heroName: 80, heroDescription: 400,
  primaryLabel: 30, secondaryLabel: 30,
  imageAlt: 120,
  aboutHeading: 60, aboutSubtitle: 100, aboutBody: 2000,
  contactNavLabel: 30, heroContactLabel: 30, contactHeading: 60, contactIntro: 300,
  testimonialsHeading: 60, certificatesHeading: 60, resumeLabel: 30,
  seoTitle: 70, seoDescription: 200, maintenanceMessage: 300,
  policyOwner: 80, policyPrivacy: 8000, policyTerms: 8000, policyCookies: 8000,
};
const BOOLEANS = ['aboutAutoScroll', 'contactFormOn', 'animationsOn', 'maintenanceOn', 'analyticsOn', 'locationOn'];
const LANGS = ['en', 'hi', 'te'];
const FILE_ID = /^[a-z0-9]{6,40}$/;
const THEMES = ['system', 'light', 'dark'];
const MAX_CONTACTS = 10;
const LINK_FIELDS = ['primaryHref', 'secondaryHref'];
const MAX_NAV = 6;

// Allows #section, /path, http(s), mailto and tel links. Anything else (e.g. javascript:) is rejected.
function cleanLink(v) {
  let s = String(v || '').trim().slice(0, 500);
  if (!s) return { value: '' };
  if (/^#[\w-]*$/.test(s) || /^\/(?!\/)\S*$/.test(s) || /^(mailto|tel):\S+$/i.test(s)) return { value: s };
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'https://' + s;
  if (!/^https?:\/\//i.test(s)) return { error: 'Links must start with #, /, https://, mailto: or tel:.' };
  try { new URL(s); } catch { return { error: 'Enter a valid link.' }; }
  return { value: s };
}

// Contact entries may be typed as a plain email address or phone number.
function cleanContactLink(v) {
  const s = String(v || '').trim();
  if (/^[^\s@/:?#]+@[^\s@/:?#]+\.[^\s@/:?#]+$/.test(s)) return cleanLink('mailto:' + s);
  if (/^\+?[\d\s().-]{6,}$/.test(s) && s.replace(/\D/g, '').length >= 6) return cleanLink('tel:' + s.replace(/[^\d+]/g, ''));
  return cleanLink(s);
}

// Partial update: only the fields present in the request are validated and changed.
function clean(b = {}) {
  const out = {};
  for (const [key, max] of Object.entries(TEXT_LIMITS)) {
    if (key in b) out[key] = String(b[key] ?? '').trim().slice(0, max);
  }
  for (const key of LINK_FIELDS) {
    if (key in b) {
      const r = cleanLink(b[key]);
      if (r.error) return { error: r.error };
      out[key] = r.value;
    }
  }
  if ('navItems' in b) {
    if (!Array.isArray(b.navItems)) return { error: 'Menu items must be a list.' };
    const items = [];
    for (const it of b.navItems.slice(0, MAX_NAV)) {
      const label = String((it && it.label) ?? '').trim().slice(0, 30);
      const rawHref = String((it && it.href) ?? '').trim();
      if (!label && !rawHref) continue;
      const r = cleanLink(rawHref);
      if (r.error) return { error: r.error };
      if (!label || !r.value) return { error: 'Each menu item needs a label and a link.' };
      items.push({ label, href: r.value });
    }
    out.navItems = items;
  }
  if ('contactLinks' in b) {
    if (!Array.isArray(b.contactLinks)) return { error: 'Contact links must be a list.' };
    const links = [];
    for (const it of b.contactLinks.slice(0, MAX_CONTACTS)) {
      const label = String((it && it.label) ?? '').trim().slice(0, 30);
      const rawHref = String((it && it.href) ?? '').trim();
      if (!label && !rawHref) continue;
      const r = cleanContactLink(rawHref);
      if (r.error) return { error: r.error };
      if (!label || !r.value) return { error: 'Each contact needs a platform name and a link.' };
      links.push({ label, href: r.value, visible: it.visible !== false });
    }
    out.contactLinks = links;
  }
  if ('defaultTheme' in b) out.defaultTheme = THEMES.includes(b.defaultTheme) ? b.defaultTheme : 'system';
  for (const k of BOOLEANS) if (k in b) out[k] = b[k] === true;
  if ('accent' in b) {
    const a = String(b.accent || '').trim();
    if (a && !/^#[0-9a-f]{6}$/i.test(a)) return { error: 'Pick a valid accent color.' };
    out.accent = a.toLowerCase();
  }
  if ('defaultLang' in b) out.defaultLang = LANGS.includes(b.defaultLang) ? b.defaultLang : 'en';
  if ('languages' in b) {
    const l = (Array.isArray(b.languages) ? b.languages : []).filter((x) => LANGS.includes(x));
    out.languages = l.length ? [...new Set(l)] : ['en'];
  }
  for (const k of ['resumeFileId', 'seoImageId']) {
    if (k in b) {
      const v = String(b[k] || '').trim();
      if (v && !FILE_ID.test(v)) return { error: 'Invalid file selection.' };
      out[k] = v;
    }
  }
  if ('resumeUrl' in b) {
    const r = String(b.resumeUrl || '').trim() ? cleanLink(b.resumeUrl) : { value: '' };
    if (r.error || (r.value && !/^https?:\/\//i.test(r.value))) return { error: 'The résumé link must start with https://' };
    out.resumeUrl = r.value;
  }
  if ('policyEmail' in b) {
    const v = String(b.policyEmail || '').trim();
    if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return { error: 'Enter a valid privacy contact email.' };
    out.policyEmail = v.slice(0, 120);
  }
  for (const [label, href] of [['primaryLabel', 'primaryHref'], ['secondaryLabel', 'secondaryHref']]) {
    if (out[label] && out[href] === '') return { error: 'Add a link for each button that has a label.' };
  }
  return { value: out };
}

module.exports = async (req, res) => {
  try {
    if (req.method === 'GET') {
      if (req.query && req.query.bundle) {
        // Versioned URLs never change meaning, so the edge may keep them; an unversioned request is always fresh.
        res.setHeader('Cache-Control', req.query.v ? 'public, s-maxage=3600, stale-while-revalidate=86400' : 'no-store');
        return res.status(200).json(await getPublicBundle());
      }
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json({ profile: await getProfile() });
    }
    if (req.method !== 'PUT') return res.status(405).json({ error: 'Method not allowed' });
    if (!(await guard(req, res))) return;

    const { value, error } = clean(req.body);
    if (error) return res.status(400).json({ error });
    const current = await getProfile();
    // Button label/link pairs are checked against the saved values when only one half is sent.
    const next = { ...current, ...value };
    for (const [label, href] of [['primaryLabel', 'primaryHref'], ['secondaryLabel', 'secondaryHref']]) {
      if (next[label] && !next[href]) return res.status(400).json({ error: 'Add a link for each button that has a label.' });
    }
    await saveProfile(next);
    activity('admin', 'Site settings updated');
    return res.status(200).json({ profile: next });
  } catch (e) {
    return sendError(res, e);
  }
};
