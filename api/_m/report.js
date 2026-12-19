// Weekly summary email.
const S = require('./stats');
const A = require('./auth');
const { sendMail } = require('./mail');
const { pipeline } = require('./db');

const top = (obj, n = 5) => Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, n);
const lines = (obj, name) => top(obj).map(([k, v]) => `  - ${name ? name(k) : k}: ${v}`).join('\n') || '  (none)';

async function sendWeeklyReport() {
  const auth = await A.getAuth(), to = A.adminEmail(auth);
  if (!to) return { ok: false, reason: 'no_email' };
  const s = await S.summary(7);
  const [msgs] = await pipeline([['LLEN', 'showcase:messages']]);
  const names = {};
  try { // show project titles instead of ids
    const { getProjects } = require('../_lib');
    (await getProjects()).forEach((p) => { names[p.id] = p.title; });
  } catch { /* ids are fine */ }
  const text = [
    'Your portfolio, last 7 days', '',
    `Visits: ${s.views}   Unique visitors: ${s.uniques}`,
    `Résumé downloads: ${s.downloads}   Messages waiting in inbox: ${msgs}`, '',
    'Top countries:', lines(s.countries), '',
    'Devices:', lines(s.devices), '',
    'Most clicked projects:', lines(s.projects, (k) => names[k] || k), '',
    'Most clicked contact links:', lines(s.contacts), '',
    'Only visitors who accepted analytics are counted. No IP addresses are stored.',
  ].join('\n');
  return sendMail({ to, subject: `Portfolio weekly report: ${s.views} visits`, text });
}

module.exports = { sendWeeklyReport };
