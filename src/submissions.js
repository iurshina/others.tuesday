import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { transaction } from './db.js';
import { cleanImage } from './images.js';

export const HOURS = Array.from({ length: 24 }, (_, i) => i);
export const AGE_GROUPS = { 'u25': [0, 24], '25-39': [25, 39], '40-59': [40, 59], '60': [60, 130] };

export class InputError extends Error {}

const now = () => new Date().toISOString();
const hashRef = (ref) => createHash('sha256').update(normaliseRef(ref)).digest('hex');
const normaliseRef = (ref) => String(ref || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

function newReference() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 symbols, so bytes map evenly
  return [...randomBytes(16)].map((b) => alphabet[b % 32]).join('').match(/.{4}/g).join('-');
}

/** Participants' words are kept as written; only Windows-style line breaks from forms are unified. */
const text = (value, max) => {
  if (typeof value !== 'string') return null;
  const s = value.replace(/\r\n/g, '\n');
  if (s.length > max) throw new InputError('tooLong');
  return s.trim() ? s : null;
};

export function isTuesday(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return false;
  const d = new Date(`${date}T00:00:00Z`);
  // one day of leeway for participants east of UTC
  return !Number.isNaN(+d) && d.toISOString().startsWith(date) && d.getUTCDay() === 2 && +d <= Date.now() + 86_400_000;
}

export function createRepository(db, storage) {
  const get = (sql, ...args) => db.prepare(sql).get(...args);
  const all = (sql, ...args) => db.prepare(sql).all(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);

  async function create(body, files, consent) {
    if (body.consent !== 'yes') throw new InputError('consent');
    if (!isTuesday(body.date)) throw new InputError('date');
    const age = body.age ? Number(body.age) : null;
    if (age !== null && !(Number.isInteger(age) && age >= 0 && age <= 130)) throw new InputError('age');
    const person = ['name', 'occupation', 'city', 'country'].map((k) => text(body[k], 120)?.trim() ?? null);
    const language = /^[a-z]{2,3}$/.test(body.language || '') ? body.language : null;
    const extra = text(body.extra, 50_000);
    const entries = HOURS.map((h) => [h, text(body[`h${h}`], 20_000)]).filter(([, t]) => t);
    const uploads = [...HOURS.flatMap((h) => (files[`p${h}`] || []).slice(0, 1).map((f) => [h, f])),
      ...(files.gallery || []).map((f) => [null, f])];
    if (!entries.length && !extra && !uploads.length) throw new InputError('empty');

    const photos = [];
    for (const [hour, file] of uploads) {
      try {
        const image = await cleanImage(file.buffer);
        const id = randomUUID();
        photos.push({ ...image, id, hour, key: `${id}.${image.ext}` });
      } catch {
        throw new InputError('photo');
      }
    }

    const reference = newReference();
    const publicId = randomBytes(8).toString('base64url');
    try {
      for (const p of photos) await storage.put(p.key, p.data, p.mime);
      transaction(db, () => {
        const { lastInsertRowid: id } = run(
          `INSERT INTO submissions (public_id, ref_hash, name, age, occupation, city, country, tuesday, language, extra, created_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
          publicId, hashRef(reference), person[0], age, person[1], person[2], person[3], body.date, language, extra, now());
        for (const [h, t] of entries) run('INSERT INTO entries VALUES (?,?,?)', id, h, t);
        for (const p of photos) run('INSERT INTO photos VALUES (?,?,?,?,?,?,?)', p.id, id, p.hour, p.key, p.mime, p.width, p.height);
        run('INSERT INTO consents VALUES (?,?,?,?)', id, consent.locale, consent.statement, now());
      });
    } catch (error) {
      await Promise.allSettled(photos.map((p) => storage.delete(p.key)));
      throw error;
    }
    return { reference, publicId };
  }

  const hydrate = (s) => s && ({
    ...s,
    entries: all('SELECT hour, body FROM entries WHERE submission_id = ? ORDER BY hour', s.id),
    photos: all('SELECT id, hour, storage_key, mime, width, height FROM photos WHERE submission_id = ? ORDER BY rowid', s.id),
    translations: all('SELECT * FROM translations WHERE submission_id = ? ORDER BY language, kind', s.id)
      .map((t) => ({ ...t, entries: JSON.parse(t.entries_json) })),
  });

  /** Only approved diaries; used by every public page. */
  function published(filters = {}) {
    const where = ["status = 'approved'"];
    const args = [];
    for (const [key, column] of [['country', 'country'], ['occupation', 'occupation'], ['language', 'language'], ['date', 'tuesday']]) {
      if (filters[key]) { where.push(`${column} = ?`); args.push(filters[key]); }
    }
    if (Object.hasOwn(AGE_GROUPS, filters.age || '')) { where.push('age BETWEEN ? AND ?'); args.push(...AGE_GROUPS[filters.age]); }
    return all(`SELECT * FROM submissions WHERE ${where.join(' AND ')} ORDER BY tuesday DESC, id DESC`, ...args);
  }

  return {
    create,
    published,
    facets: () => Object.fromEntries([['country', 'country'], ['occupation', 'occupation'], ['language', 'language'], ['date', 'tuesday']]
      .map(([key, c]) => [key, all(`SELECT DISTINCT ${c} v FROM submissions WHERE status = 'approved' AND ${c} IS NOT NULL ORDER BY v`).map((r) => r.v)])),
    findPublished: (publicId) => hydrate(get("SELECT * FROM submissions WHERE public_id = ? AND status = 'approved'", publicId)),
    random: (not = '') => (get("SELECT public_id FROM submissions WHERE status = 'approved' AND public_id != ? ORDER BY random() LIMIT 1", not)
      || get("SELECT public_id FROM submissions WHERE status = 'approved' LIMIT 1"))?.public_id,
    byHour(hour, filters) {
      const ids = new Map(published(filters).map((s) => [s.id, s]));
      return all(`SELECT submission_id id FROM entries WHERE hour = ? UNION SELECT submission_id FROM photos WHERE hour = ?`, hour, hour)
        .filter((r) => ids.has(r.id)).map((r) => hydrate(ids.get(r.id))).sort(() => Math.random() - 0.5);
    },
    photo: (id) => get('SELECT p.*, s.status FROM photos p JOIN submissions s ON s.id = p.submission_id WHERE p.id = ?', id),

    requestRemoval(reference, message) {
      const s = get('SELECT id FROM submissions WHERE ref_hash = ?', hashRef(reference));
      if (!s) return false;
      if (!get('SELECT 1 FROM removal_requests WHERE submission_id = ? AND handled_at IS NULL', s.id))
        run('INSERT INTO removal_requests (submission_id, message, created_at) VALUES (?,?,?)', s.id, text(message, 2000), now());
      return true;
    },

    // --- administration ---
    snapshot: (file) => db.prepare('VACUUM INTO ?').run(file),
    list: (status) => all('SELECT * FROM submissions WHERE status = ? ORDER BY created_at', status),
    counts: () => Object.fromEntries(all('SELECT status, count(*) n FROM submissions GROUP BY status').map((r) => [r.status, r.n])),
    find(id) {
      const s = hydrate(get('SELECT * FROM submissions WHERE id = ?', id));
      return s && { ...s, consent: get('SELECT locale, statement, given_at FROM consents WHERE submission_id = ?', s.id) };
    },
    setStatus: (id, status) => run('UPDATE submissions SET status = ?, reviewed_at = ? WHERE id = ?', status, now(), id),
    removalRequests: () => all(`SELECT r.*, s.status, s.public_id FROM removal_requests r JOIN submissions s ON s.id = r.submission_id
      WHERE r.handled_at IS NULL ORDER BY r.created_at`),
    closeRemoval: (id) => run('UPDATE removal_requests SET handled_at = ? WHERE id = ?', now(), id),
    async remove(id) {
      // files first: if storage fails, the record remains and deletion can be retried
      for (const p of all('SELECT storage_key FROM photos WHERE submission_id = ?', id)) await storage.delete(p.storage_key);
      run('DELETE FROM submissions WHERE id = ?', id);
    },
    saveTranslation(id, body) {
      const language = String(body.language || '').trim().toLowerCase();
      if (!/^[a-z]{2,3}$/.test(language) || !['human', 'machine'].includes(body.kind)) throw new InputError('translation');
      const entries = Object.fromEntries(HOURS.map((h) => [h, text(body[`h${h}`], 40_000)]).filter(([, t]) => t));
      const extra = text(body.extra, 100_000);
      if (!Object.keys(entries).length && !extra) throw new InputError('empty');
      run(`INSERT INTO translations (submission_id, language, kind, entries_json, extra, updated_at) VALUES (?,?,?,?,?,?)
           ON CONFLICT (submission_id, language, kind) DO UPDATE SET entries_json = excluded.entries_json, extra = excluded.extra, updated_at = excluded.updated_at`,
        id, language, body.kind, JSON.stringify(entries), extra, now());
    },
    deleteTranslation: (id, translationId) => run('DELETE FROM translations WHERE id = ? AND submission_id = ?', translationId, id),
    exportAll() {
      return all('SELECT id FROM submissions ORDER BY id').map(({ id }) => {
        const { ref_hash, ...s } = this.find(id);
        return { ...s, translations: s.translations.map(({ entries_json, ...t }) => t),
          removalRequests: all('SELECT message, created_at, handled_at FROM removal_requests WHERE submission_id = ?', id) };
      });
    },
  };
}
