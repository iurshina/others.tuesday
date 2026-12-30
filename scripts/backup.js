// Copies the live database and photos to this computer, one dated folder per run.
// Each folder can be opened locally with: DATA_DIR=<folder> npm start
import { access, link, mkdir, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';

const url = (process.env.BACKUP_URL || '').replace(/\/$/, '');
const password = process.env.BACKUP_PASSWORD;
const root = process.env.BACKUP_DIR || join(homedir(), 'TuesdayBackups');
const keep = Number(process.env.BACKUP_KEEP || 8);
if (!url || !password) throw new Error('Set BACKUP_URL and BACKUP_PASSWORD in .env.backup');
if (!/^https:\/\/|^http:\/\/localhost[:/]/.test(`${url}/`)) throw new Error('BACKUP_URL must use https, so the password is not sent in the clear.');

const login = await fetch(`${url}/admin/login`, { method: 'POST', redirect: 'manual', body: new URLSearchParams({ password }) });
const cookie = login.headers.get('set-cookie')?.split(';')[0];
if (!cookie) throw new Error(`Could not log in (HTTP ${login.status}).`);
const request = (path) => fetch(url + path, { headers: { cookie }, redirect: 'manual' });
async function download(path) {
  const response = await request(path);
  if (response.status !== 200) throw new Error(`${path} failed (HTTP ${response.status}).`);
  return Buffer.from(await response.arrayBuffer());
}

await mkdir(root, { recursive: true, mode: 0o700 });
const dated = /^\d{4}-\d{2}-\d{2}T[\d-]+Z$/;
const older = (await readdir(root)).filter((n) => dated.test(n)).sort();
const previous = older.at(-1);
const name = new Date().toISOString().replace(/[:.]/g, '-');
const partial = join(root, `${name}.partial`);
await mkdir(join(partial, 'photos'), { recursive: true, mode: 0o700 });

try {
  await writeFile(join(partial, 'tuesdays.db'), await download('/admin/backup.db'), { mode: 0o600 });
  const exported = await download('/admin/export.json');
  await writeFile(join(partial, 'export.json'), exported, { mode: 0o600 });
  let count = 0;
  for (const photo of JSON.parse(exported).submissions.flatMap((s) => s.photos)) {
    const key = basename(photo.storage_key);
    const target = join(partial, 'photos', key);
    const existing = previous && join(root, previous, 'photos', key);
    // unchanged photos are hard-linked, so they are neither downloaded nor stored twice
    if (existing && await access(existing).then(() => true, () => false)) await link(existing, target);
    else await writeFile(target, await download(`/photos/${photo.id}`), { mode: 0o600 });
    count++;
  }
  await rename(partial, join(root, name));
  // old copies are dropped, so removed diaries also disappear from backups in time
  for (const old of [...older, name].slice(0, -keep)) await rm(join(root, old), { recursive: true, force: true });
  console.log(`${new Date().toISOString()} saved ${count} photos and the database to ${join(root, name)}`);
} catch (error) {
  await rm(partial, { recursive: true, force: true });
  throw error;
}
