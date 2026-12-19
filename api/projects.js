const { getProjects, saveProjects, isPublicProject, slugify, STATUSES, guard, isAdmin, activity, sendError } = require('./_lib');

const TYPES = ['Website', 'App', 'Game', 'Other'];
const FILE_ID = /^[a-z0-9]{6,40}$/;

function cleanTags(v) {
  const raw = Array.isArray(v) ? v : String(v || '').split(',');
  const seen = new Set(), tags = [];
  for (const t of raw) {
    const tag = String(t).trim().replace(/\s+/g, ' ').slice(0, 24);
    if (tag && !seen.has(tag.toLowerCase())) { seen.add(tag.toLowerCase()); tags.push(tag); }
  }
  return tags.slice(0, 8);
}

function clean(b = {}) {
  const title = String(b.title || '').trim().slice(0, 80);
  const description = String(b.description || '').trim().slice(0, 600);
  const details = String(b.details || '').trim().slice(0, 3000);
  let url = String(b.url || '').trim();
  if (url && !/^https?:\/\//i.test(url)) url = 'https://' + url;
  try { new URL(url); } catch { return { error: 'Enter a valid project link.' }; }
  if (!title) return { error: 'Add a project title.' };
  const screenshot = String(b.screenshot || '').trim();
  if (screenshot && !FILE_ID.test(screenshot)) return { error: 'Invalid screenshot selection.' };
  return { value: {
    title, url, description, details, screenshot, tags: cleanTags(b.tags),
    type: TYPES.includes(b.type) ? b.type : 'Other',
    status: STATUSES.includes(b.status) ? b.status : 'published',
  } };
}

module.exports = async (req, res) => {
  try {
    if (req.method === 'GET') {
      res.setHeader('Cache-Control', 'no-store');
      const list = await getProjects();
      const admin = req.query.all && await isAdmin(req);
      return res.status(200).json({ projects: admin ? list : list.filter(isPublicProject) });
    }

    if (!(await guard(req, res))) return;
    const list = await getProjects();

    if (req.method === 'POST') {
      const { value, error } = clean(req.body);
      if (error) return res.status(400).json({ error });
      const id = Date.now().toString(36);
      const item = { id, createdAt: Date.now(), slug: `${slugify(value.title) || 'project'}-${id}`, ...value };
      await saveProjects([item, ...list]);
      activity('admin', `Project added: ${item.title}`);
      return res.status(201).json({ project: item });
    }

    // Drag-and-drop ordering: the full list of ids in the new order.
    if (req.method === 'PUT' && !req.query.id && Array.isArray(req.body && req.body.order)) {
      const rank = new Map(req.body.order.map((id, i) => [id, i]));
      const sorted = [...list].sort((a, b) => (rank.has(a.id) ? rank.get(a.id) : 1e6) - (rank.has(b.id) ? rank.get(b.id) : 1e6));
      await saveProjects(sorted, 'Project order');
      return res.status(200).json({ projects: sorted });
    }

    const id = req.query.id;
    const idx = list.findIndex((p) => p.id === id);
    if (idx === -1) return res.status(404).json({ error: 'Project not found.' });

    if (req.method === 'PUT') {
      const { value, error } = clean(req.body);
      if (error) return res.status(400).json({ error });
      list[idx] = { ...list[idx], ...value };
      await saveProjects(list);
      activity('admin', `Project updated: ${value.title}`);
      return res.status(200).json({ project: list[idx] });
    }

    if (req.method === 'DELETE') {
      const [gone] = list.splice(idx, 1);
      await saveProjects(list);
      activity('admin', `Project deleted: ${gone.title}`);
      return res.status(200).json({ ok: true });
    }

    res.status(405).json({ error: 'Method not allowed' });
  } catch (e) {
    return sendError(res, e);
  }
};
