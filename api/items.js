// Testimonials and certificates: simple ordered lists with a visibility switch.
const { getItems, saveItems, guard, isAdmin, activity, sendError } = require('./_lib');

const TYPES = ['testimonials', 'certificates'];
const FILE_ID = /^[a-z0-9]{6,40}$/;
const txt = (v, n) => String(v || '').trim().slice(0, n);
const fileId = (v) => { const s = txt(v, 40); return s && !FILE_ID.test(s) ? null : s; };

function clean(type, b = {}) {
  const image = fileId(b.image);
  if (image === null) return { error: 'Invalid image selection.' };
  const visible = b.visible !== false;
  if (type === 'testimonials') {
    const name = txt(b.name, 60), text = txt(b.text, 500);
    if (!name || !text) return { error: 'Add a name and the testimonial text.' };
    return { value: { name, role: txt(b.role, 80), text, image, visible } };
  }
  const title = txt(b.title, 100);
  if (!title) return { error: 'Add a certificate title.' };
  let url = txt(b.url, 500);
  if (url) {
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
    try { new URL(url); } catch { return { error: 'Enter a valid certificate link.' }; }
  }
  return { value: { title, issuer: txt(b.issuer, 80), date: txt(b.date, 30), url, image, visible } };
}

module.exports = async (req, res) => {
  try {
    const type = req.query.type;
    if (!TYPES.includes(type)) return res.status(400).json({ error: 'Unknown list.' });

    if (req.method === 'GET') {
      res.setHeader('Cache-Control', 'no-store');
      const list = await getItems(type);
      return res.status(200).json({ items: (await isAdmin(req)) ? list : list.filter((x) => x.visible !== false) });
    }

    if (!(await guard(req, res))) return;
    const list = await getItems(type);

    if (req.method === 'POST') {
      const { value, error } = clean(type, req.body);
      if (error) return res.status(400).json({ error });
      const item = { id: Date.now().toString(36), createdAt: Date.now(), ...value };
      await saveItems(type, [...list, item]);
      activity('admin', `${type === 'testimonials' ? 'Testimonial' : 'Certificate'} added`);
      return res.status(201).json({ item });
    }

    if (req.method === 'PUT' && !req.query.id && Array.isArray(req.body && req.body.order)) {
      const rank = new Map(req.body.order.map((id, i) => [id, i]));
      const sorted = [...list].sort((a, b) => (rank.has(a.id) ? rank.get(a.id) : 1e6) - (rank.has(b.id) ? rank.get(b.id) : 1e6));
      await saveItems(type, sorted);
      return res.status(200).json({ items: sorted });
    }

    const idx = list.findIndex((x) => x.id === req.query.id);
    if (idx === -1) return res.status(404).json({ error: 'Not found.' });

    if (req.method === 'PUT') {
      const { value, error } = clean(type, req.body);
      if (error) return res.status(400).json({ error });
      list[idx] = { ...list[idx], ...value };
      await saveItems(type, list);
      return res.status(200).json({ item: list[idx] });
    }
    if (req.method === 'DELETE') {
      list.splice(idx, 1);
      await saveItems(type, list);
      return res.status(200).json({ ok: true });
    }
    res.status(405).json({ error: 'Method not allowed' });
  } catch (e) {
    return sendError(res, e);
  }
};
