// Shared content layer: database keys, defaults, version history and the public data bundle.
const { redis, pipeline, parse, getJson } = require('./_m/db');
const auth = require('./_m/auth');

const K = {
  projects: 'showcase:projects', profile: 'showcase:profile', image: 'showcase:profile-image',
  testimonials: 'showcase:testimonials', certificates: 'showcase:certificates',
  files: 'showcase:files', ver: 'showcase:ver', versions: 'showcase:versions', activity: 'showcase:activity',
};

// Site content managed from the admin panel. Nothing is hardcoded in the page.
const EMPTY_PROFILE = {
  brand: '', adminLoginLabel: '', navItems: [],
  heroGreeting: '', heroName: '', heroDescription: '',
  primaryLabel: '', primaryHref: '', secondaryLabel: '', secondaryHref: '',
  imageAlt: '', imageVersion: 0,
  aboutHeading: '', aboutSubtitle: '', aboutBody: '', aboutAutoScroll: true,
  contactNavLabel: 'Contact Me', heroContactLabel: 'Contact Me',
  contactHeading: 'Contact Me', contactIntro: '', contactLinks: [], contactFormOn: true,
  testimonialsHeading: '', certificatesHeading: '',
  resumeFileId: '', resumeUrl: '', resumeLabel: '',
  defaultTheme: 'system', accent: '', animationsOn: true,
  defaultLang: 'en', languages: ['en', 'hi', 'te'],
  seoTitle: '', seoDescription: '', seoImageId: '',
  maintenanceOn: false, maintenanceMessage: '',
  analyticsOn: true, locationOn: true,
  policyOwner: '', policyEmail: '', policyPrivacy: '', policyTerms: '', policyCookies: '',
};

const slugify = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50);
const STATUSES = ['published', 'featured', 'draft', 'hidden'];
function normalizeProject(p) {
  return {
    ...p, status: STATUSES.includes(p.status) ? p.status : 'published',
    tags: Array.isArray(p.tags) ? p.tags : [], details: p.details || '', screenshot: p.screenshot || '',
    slug: p.slug || `${slugify(p.title) || 'project'}-${p.id}`,
  };
}
const isPublicProject = (p) => p.status === 'published' || p.status === 'featured';

const getProfile = async () => ({ ...EMPTY_PROFILE, ...(await getJson(K.profile, {})) });
const getProjects = async () => (await getJson(K.projects, [])).map(normalizeProject);
const getItems = (type) => getJson(K[type], []);

// Every content write keeps the previous value (for undo) and bumps the version that live pages watch.
async function saveContent(key, value, label) {
  const old = await redis(['GET', key]);
  const next = JSON.stringify(value);
  const cmds = [['SET', key, next], ['INCR', K.ver]];
  if (old && old !== next) {
    cmds.push(['LPUSH', K.versions, JSON.stringify({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), t: Date.now(), key, label, value: old })], ['LTRIM', K.versions, 0, 39]);
  }
  await pipeline(cmds);
}
const saveProfile = (p, label = 'Site settings') => saveContent(K.profile, p, label);
const saveProjects = (l, label = 'Projects') => saveContent(K.projects, l, label);
const saveItems = (type, l) => saveContent(K[type], l, type === 'testimonials' ? 'Testimonials' : 'Certificates');

async function activity(type, text) {
  await pipeline([['LPUSH', K.activity, JSON.stringify({ t: Date.now(), type, text: String(text).slice(0, 160) })], ['LTRIM', K.activity, 0, 99]]).catch(() => {});
}

// One round trip gives the public site everything it renders.
async function getPublicBundle() {
  const [p, pr, te, ce, v] = await pipeline([['GET', K.profile], ['GET', K.projects], ['GET', K.testimonials], ['GET', K.certificates], ['GET', K.ver]]);
  const projects = parse(pr, []).map(normalizeProject).filter(isPublicProject);
  projects.sort((a, b) => (b.status === 'featured') - (a.status === 'featured'));
  const visible = (raw) => parse(raw, []).filter((x) => x.visible !== false);
  return {
    profile: { ...EMPTY_PROFILE, ...parse(p, {}) }, projects,
    testimonials: visible(te), certificates: visible(ce), v: Number(v || 0),
  };
}

function sendError(res, e) {
  if (e && e.message === 'NO_DB') return res.status(503).json({ error: 'Database not connected. See README step 3.', noDb: true });
  console.error(e);
  return res.status(500).json({ error: 'Something went wrong on the server.' });
}

const guard = async (req, res) => {
  if (await auth.isAdmin(req)) return true;
  res.status(401).json({ error: 'Sign in again.' });
  return false;
};

module.exports = {
  K, EMPTY_PROFILE, redis, pipeline, saveContent, getProfile, saveProfile, getProjects, saveProjects, getItems, saveItems,
  normalizeProject, isPublicProject, slugify, STATUSES, getPublicBundle, activity, sendError, guard,
  isAdmin: auth.isAdmin, safeEqual: auth.safeEqual,
};
