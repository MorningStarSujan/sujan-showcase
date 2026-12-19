const { getProfile, saveProfile, K, redis, guard, activity, sendError } = require('./_lib');
const { parse } = require('./_m/db');

const IMAGE_KEY = K.image;
const getImage = () => redis(['GET', IMAGE_KEY]);
const saveImage = (v) => redis(['SET', IMAGE_KEY, v]);
const deleteImage = () => redis(['DEL', IMAGE_KEY]);
const fileKey = (id, thumb) => `showcase:file:${id}${thumb ? ':s' : ''}`;
const ID = /^[a-z0-9]{6,40}$/;
const MAX_FILES = 60;
const PDF_URL = /^data:(application\/pdf);base64,([A-Za-z0-9+/]+={0,2})$/;
const HOST = /^(?=.{4,100}$)([a-z0-9-]+\.)+[a-z]{2,24}$/;

async function favicon(req, res) {
  const host = String(req.query.favicon || '').toLowerCase();
  if (!HOST.test(host)) return res.status(400).json({ error: 'Bad host.' });
  try {
    const r = await fetch(`https://www.google.com/s2/favicons?domain=${host}&sz=64`, { signal: AbortSignal.timeout(4000) });
    const buf = Buffer.from(await r.arrayBuffer());
    if (!r.ok || !signatureMatches('image/png', buf)) return res.status(404).json({ error: 'No icon.' });
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=2592000, s-maxage=2592000, stale-while-revalidate=86400');
    return res.status(200).send(buf);
  } catch { return res.status(404).json({ error: 'No icon.' }); }
}

const MAX_BYTES = 500 * 1024;          // decoded size; keeps the stored value well under Redis REST limits
const MAX_DATA_URL = 700 * 1024;       // base64 text length guard before any parsing
const DATA_URL = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/;

// Check the real file signature so the declared type can't be faked. SVG is intentionally not allowed.
function signatureMatches(mime, buf) {
  if (mime === 'image/jpeg') return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  if (mime === 'image/png') return buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (mime === 'image/webp') return buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP';
  return false;
}

function parseImage(dataUrl, maxBytes) {
  const str = String(dataUrl || '');
  if (str.length > maxBytes * 1.4 + 100) return { error: 'Image is too large. Choose a smaller one.', code: 413 };
  const m = DATA_URL.exec(str);
  if (!m) return { error: 'Upload a JPG, PNG or WebP image.', code: 400 };
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > maxBytes) return { error: 'Image is too large. Choose a smaller one.', code: 413 };
  if (!signatureMatches(m[1], buf)) return { error: 'That file is not a valid image.', code: 400 };
  return { mime: m[1], buf, dataUrl: str };
}

module.exports = async (req, res) => {
  try {
    if (req.method === 'GET') {
      const q = req.query || {};
      if (q.favicon) return favicon(req, res);
      if (q.list) {
        if (!(await guard(req, res))) return;
        res.setHeader('Cache-Control', 'no-store');
        return res.status(200).json({ files: parse(await redis(['GET', K.files]), []) });
      }
      if (q.id) {
        if (!ID.test(String(q.id))) return res.status(404).json({ error: 'No file.' });
        const stored = await redis(['GET', fileKey(q.id, q.s)]) || (q.s ? await redis(['GET', fileKey(q.id)]) : null);
        const m = stored && (DATA_URL.exec(stored) || PDF_URL.exec(stored));
        if (!m) return res.status(404).json({ error: 'No file.' });
        res.setHeader('Content-Type', m[1]);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        if (m[1] === 'application/pdf') {
          const meta = parse(await redis(['GET', K.files]), []).find((f) => f.id === q.id);
          const name = String((meta && meta.name) || 'document').replace(/[^\w. -]/g, '').slice(0, 80) || 'document';
          res.setHeader('Content-Disposition', `${q.dl ? 'attachment' : 'inline'}; filename="${name.replace(/\.pdf$/i, '')}.pdf"`);
        }
        return res.status(200).send(Buffer.from(m[2], 'base64'));
      }
      const stored = await getImage();
      const m = stored && DATA_URL.exec(stored);
      if (!m) return res.status(404).json({ error: 'No image.' });
      res.setHeader('Content-Type', m[1]);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      // The page requests ?v=<version>, so a changed image always has a new URL and can be cached hard.
      res.setHeader('Cache-Control', req.query && req.query.v ? 'public, max-age=31536000, immutable' : 'no-cache');
      return res.status(200).send(Buffer.from(m[2], 'base64'));
    }

    if (req.method !== 'POST' && req.method !== 'DELETE') return res.status(405).json({ error: 'Method not allowed' });
    if (!(await guard(req, res))) return;

    if (req.method === 'DELETE') {
      if (req.query.id) {
        const id = String(req.query.id);
        if (!ID.test(id)) return res.status(400).json({ error: 'Bad id.' });
        const files = parse(await redis(['GET', K.files]), []).filter((f) => f.id !== id);
        await Promise.all([redis(['DEL', fileKey(id)]), redis(['DEL', fileKey(id, true)]), redis(['SET', K.files, JSON.stringify(files)])]);
        return res.status(200).json({ files });
      }
      await deleteImage();
      const profile = { ...(await getProfile()), imageVersion: 0 };
      await saveProfile(profile, 'Profile photo');
      return res.status(200).json({ profile });
    }

    const b = req.body || {};
    // Library upload: images (with a small preview) and PDF documents such as a résumé.
    if (b.kind === 'library') {
      const files = parse(await redis(['GET', K.files]), []);
      if (files.length >= MAX_FILES) return res.status(400).json({ error: `The library is full (${MAX_FILES} files). Delete some first.` });
      const name = String(b.name || 'file').replace(/[^\w. -]/g, '').slice(0, 80) || 'file';
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      let meta;
      const pdf = PDF_URL.exec(String(b.dataUrl || ''));
      if (pdf) {
        const buf = Buffer.from(pdf[2], 'base64');
        if (buf.length > MAX_BYTES) return res.status(413).json({ error: 'The PDF is too large (limit 500 KB). Compress it or use a link instead.' });
        if (buf.subarray(0, 5).toString('ascii') !== '%PDF-') return res.status(400).json({ error: 'That file is not a valid PDF.' });
        await redis(['SET', fileKey(id), b.dataUrl]);
        meta = { id, name, mime: 'application/pdf', size: buf.length, at: Date.now() };
      } else {
        const full = parseImage(b.dataUrl, MAX_BYTES);
        if (full.error) return res.status(full.code).json({ error: full.error });
        const thumb = b.thumbUrl ? parseImage(b.thumbUrl, 120 * 1024) : null;
        if (thumb && thumb.error) return res.status(thumb.code).json({ error: thumb.error });
        await redis(['SET', fileKey(id), full.dataUrl]);
        if (thumb) await redis(['SET', fileKey(id, true), thumb.dataUrl]);
        meta = { id, name, mime: full.mime, size: full.buf.length, at: Date.now() };
      }
      files.unshift(meta);
      await redis(['SET', K.files, JSON.stringify(files)]);
      activity('admin', `File uploaded: ${name}`);
      return res.status(201).json({ file: meta, files });
    }

    const dataUrl = String(b.dataUrl || '');
    if (dataUrl.length > MAX_DATA_URL) return res.status(413).json({ error: 'Image is too large. Choose a smaller one.' });
    const m = DATA_URL.exec(dataUrl);
    if (!m) return res.status(400).json({ error: 'Upload a JPG, PNG or WebP image.' });
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length > MAX_BYTES) return res.status(413).json({ error: 'Image is too large. Choose a smaller one.' });
    if (!signatureMatches(m[1], buf)) return res.status(400).json({ error: 'That file is not a valid image.' });

    await saveImage(dataUrl);
    const profile = { ...(await getProfile()), imageVersion: Date.now() };
    await saveProfile(profile, 'Profile photo');
    return res.status(200).json({ profile });
  } catch (e) {
    return sendError(res, e);
  }
};
