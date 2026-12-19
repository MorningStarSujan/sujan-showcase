// Admin tools: backup / restore, version history with undo, and an on-demand report.
const { K, EMPTY_PROFILE, redis, pipeline, getProfile, getProjects, getItems, saveProfile, saveProjects, saveItems, saveContent, guard, activity, sendError, slugify, STATUSES } = require('./_lib');
const { parse } = require('./_m/db');
const { sendWeeklyReport } = require('./_m/report');

const FORMAT = 'showcase-backup-v1';
const MAX_BODY_CHARS = 3.6e6; // Vercel functions accept about 4.5 MB per request or response
const str = (v, n) => String(v == null ? '' : v).slice(0, n);
const fid = (v) => (/^[a-z0-9]{6,40}$/.test(String(v || '')) ? String(v) : '');
const http = (v) => { try { const u = new URL(String(v)); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch { return ''; } };

// Restores accept only the fields the site itself writes, so a hand-edited file can't inject anything else.
function cleanProfile(p) {
  const out = {};
  for (const k of Object.keys(EMPTY_PROFILE)) {
    if (!(k in p)) continue;
    const d = EMPTY_PROFILE[k], v = p[k];
    if (typeof d === 'boolean') out[k] = v === true;
    else if (typeof d === 'number') out[k] = Number(v) || 0;
    else if (Array.isArray(d)) out[k] = Array.isArray(v) ? v.slice(0, 12).map((x) => (x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).slice(0, 5).map(([a, b]) => [str(a, 20), typeof b === 'boolean' ? b : str(b, 500)])) : str(x, 10))) : [];
    else out[k] = str(v, 8000);
  }
  return out;
}
const cleanProjects = (l) => (Array.isArray(l) ? l : []).slice(0, 200).filter((p) => p && p.id && p.title && http(p.url)).map((p) => ({
  id: str(p.id, 30), createdAt: Number(p.createdAt) || Date.now(), title: str(p.title, 80), url: http(p.url), description: str(p.description, 600),
  details: str(p.details, 3000), type: ['Website', 'App', 'Game', 'Other'].includes(p.type) ? p.type : 'Other',
  status: STATUSES.includes(p.status) ? p.status : 'published', tags: (Array.isArray(p.tags) ? p.tags : []).slice(0, 8).map((t) => str(t, 24)),
  screenshot: fid(p.screenshot), slug: slugify(p.slug) || `${slugify(p.title) || 'project'}-${str(p.id, 30)}`,
}));
const cleanItems = (type, l) => (Array.isArray(l) ? l : []).slice(0, 100).filter((x) => x && x.id).map((x) => (type === 'testimonials'
  ? { id: str(x.id, 30), createdAt: Number(x.createdAt) || Date.now(), name: str(x.name, 60), role: str(x.role, 80), text: str(x.text, 500), image: fid(x.image), visible: x.visible !== false }
  : { id: str(x.id, 30), createdAt: Number(x.createdAt) || Date.now(), title: str(x.title, 100), issuer: str(x.issuer, 80), date: str(x.date, 30), url: http(x.url) || '', image: fid(x.image), visible: x.visible !== false }));

module.exports = async (req, res) => {
  try {
    if (!(await guard(req, res))) return;
    const a = req.query.a;
    res.setHeader('Cache-Control', 'no-store');

    if (req.method === 'GET' && a === 'backup') {
      const data = {
        profile: await getProfile(), projects: await getProjects(),
        testimonials: await getItems('testimonials'), certificates: await getItems('certificates'),
        filesMeta: parse(await redis(['GET', K.files]), []),
      };
      const out = { format: FORMAT, at: new Date().toISOString(), data };
      if (req.query.files) {
        const ids = data.filesMeta.map((f) => f.id);
        const vals = await pipeline([['GET', K.image], ...ids.flatMap((id) => [['GET', `showcase:file:${id}`], ['GET', `showcase:file:${id}:s`]])]);
        out.files = { profile: vals[0], items: Object.fromEntries(ids.map((id, i) => [id, { full: vals[1 + i * 2], thumb: vals[2 + i * 2] }])) };
        if (JSON.stringify(out).length > MAX_BODY_CHARS) { delete out.files; out.filesSkipped = true; }
      }
      return res.status(200).json(out);
    }

    if (req.method === 'POST' && a === 'restore') {
      const b = req.body && req.body.backup;
      if (!b || b.format !== FORMAT || !b.data) return res.status(400).json({ error: 'This is not a backup file from this site.' });
      const d = b.data;
      // Every write keeps the old value in version history, so a restore can be undone.
      await saveProfile({ ...EMPTY_PROFILE, ...cleanProfile(d.profile || {}) }, 'Restore: settings');
      await saveProjects(cleanProjects(d.projects), 'Restore: projects');
      await saveItems('testimonials', cleanItems('testimonials', d.testimonials));
      await saveItems('certificates', cleanItems('certificates', d.certificates));
      let restoredFiles = 0;
      if (b.files && req.body.withFiles) {
        const meta = [];
        for (const m of (d.filesMeta || []).slice(0, 60)) {
          const id = fid(m.id), f = b.files.items && b.files.items[id];
          if (!id || !f || !/^data:(image\/(jpeg|png|webp)|application\/pdf);base64,[A-Za-z0-9+/]+={0,2}$/.test(f.full || '')) continue;
          await redis(['SET', `showcase:file:${id}`, f.full]);
          if (/^data:image\/(jpeg|png|webp);base64,/.test(f.thumb || '')) await redis(['SET', `showcase:file:${id}:s`, f.thumb]);
          meta.push({ id, name: str(m.name, 80), mime: str(m.mime, 30), size: Number(m.size) || 0, at: Number(m.at) || Date.now() });
          restoredFiles++;
        }
        await redis(['SET', K.files, JSON.stringify(meta)]);
        if (/^data:image\/(jpeg|png|webp);base64,/.test(b.files.profile || '')) await redis(['SET', K.image, b.files.profile]);
      }
      activity('admin', 'Backup restored');
      return res.status(200).json({ ok: true, restoredFiles });
    }

    if (req.method === 'GET' && a === 'versions') {
      const rows = (await redis(['LRANGE', K.versions, 0, 39])).map((x) => parse(x, null)).filter(Boolean);
      return res.status(200).json({ versions: rows.map(({ id, t, label, key, value }) => ({ id, t, label, key, size: String(value).length })) });
    }

    if (req.method === 'POST' && a === 'undo') {
      const rows = (await redis(['LRANGE', K.versions, 0, 39])).map((x) => parse(x, null)).filter(Boolean);
      const v = rows.find((r) => r.id === (req.body && req.body.id));
      if (!v) return res.status(404).json({ error: 'That version is no longer available.' });
      if (!Object.values(K).includes(v.key) || v.key === K.versions) return res.status(400).json({ error: 'Cannot restore this item.' });
      await saveContent(v.key, parse(v.value, null), `Undo: ${v.label}`);
      activity('admin', `Restored earlier version of ${v.label}`);
      return res.status(200).json({ ok: true });
    }

    if (req.method === 'POST' && a === 'report') {
      const r = await sendWeeklyReport();
      return r.ok ? res.status(200).json({ ok: true }) : res.status(502).json({ error: r.reason === 'no_email' ? 'Set ADMIN_EMAIL first.' : 'Email is not configured or was rejected. See the Security page.' });
    }

    return res.status(400).json({ error: 'Unknown request.' });
  } catch (e) {
    return sendError(res, e);
  }
};
