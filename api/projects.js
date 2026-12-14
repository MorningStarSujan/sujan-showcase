const { getProjects, saveProjects, isAdmin } = require('./_lib');

const TYPES = ['Website', 'App', 'Game', 'Other'];

function clean(b = {}) {
  const title = String(b.title || '').trim().slice(0, 80);
  const description = String(b.description || '').trim().slice(0, 600);
  let url = String(b.url || '').trim();
  if (url && !/^https?:\/\//i.test(url)) url = 'https://' + url;
  try { new URL(url); } catch { return { error: 'Enter a valid project link.' }; }
  if (!title) return { error: 'Add a project title.' };
  const type = TYPES.includes(b.type) ? b.type : 'Other';
  return { value: { title, url, description, type } };
}

module.exports = async (req, res) => {
  try {
    if (req.method === 'GET') {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json({ projects: await getProjects() });
    }

    if (!isAdmin(req)) return res.status(401).json({ error: 'Sign in again.' });
    const list = await getProjects();

    if (req.method === 'POST') {
      const { value, error } = clean(req.body);
      if (error) return res.status(400).json({ error });
      const item = { id: Date.now().toString(36), createdAt: Date.now(), ...value };
      await saveProjects([item, ...list]);
      return res.status(201).json({ project: item });
    }

    const id = req.query.id;
    const idx = list.findIndex((p) => p.id === id);
    if (idx === -1) return res.status(404).json({ error: 'Project not found.' });

    if (req.method === 'PUT') {
      const { value, error } = clean(req.body);
      if (error) return res.status(400).json({ error });
      list[idx] = { ...list[idx], ...value };
      await saveProjects(list);
      return res.status(200).json({ project: list[idx] });
    }

    if (req.method === 'DELETE') {
      list.splice(idx, 1);
      await saveProjects(list);
      return res.status(200).json({ ok: true });
    }

    res.status(405).json({ error: 'Method not allowed' });
  } catch (e) {
    if (e.message === 'NO_DB') {
      return res.status(503).json({ error: 'Database not connected. See README step 3.', noDb: true });
    }
    res.status(500).json({ error: 'Something went wrong on the server.' });
  }
};
