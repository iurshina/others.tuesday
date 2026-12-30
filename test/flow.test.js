import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { DatabaseSync } from 'node:sqlite';
import sharp from 'sharp';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';

let server, base, dir, db, repo, cookie;
const mails = [];
const mailTransport = { sendMail: async (mail) => { mails.push(mail); throw new Error('mail server down (expected in this test)'); } };

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'tuesdays-'));
  const created = await createApp(loadConfig({ DATA_DIR: dir, ADMIN_PASSWORD: 'test-password', SUBMIT_LIMIT_PER_HOUR: '20', NOTIFY_EMAIL: 'owner@example.org' }), { mailTransport });
  ({ db, repo } = created);
  server = created.app.listen(0);
  base = `http://localhost:${server.address().port}`;
});
after(async () => { server.close(); db.close(); await rm(dir, { recursive: true, force: true }); });

const get = (path, headers = {}) => fetch(base + path, { headers, redirect: 'manual' });
const post = (path, body, headers = {}) => fetch(base + path, { method: 'POST', body, headers, redirect: 'manual' });
const form = (fields) => { const f = new FormData(); for (const [k, v] of Object.entries(fields)) f.append(k, v); return f; };
const admin = (path, fields) => post(path, new URLSearchParams(fields), { cookie });
const valid = { date: '2026-12-29', consent: 'yes', h7: '  coffee\r\n\r\n<script>alert(1)</script>  ' };
const send = (fields) => post('/share', form(fields), { Accept: 'application/json' });

test('rejects incomplete or suspicious submissions', async () => {
  for (const fields of [{ ...valid, consent: '' }, { ...valid, date: '2026-12-30' }, { ...valid, date: '2099-01-06' },
    { date: valid.date, consent: 'yes' }, { ...valid, website: 'spam' }, { ...valid, p3: new File(['not an image'], 'x.jpg', { type: 'image/jpeg' }) }]) {
    assert.equal((await send(fields)).status, 400);
  }
  assert.equal(repo.list('pending').length, 0);
  assert.equal(mails.length, 0);
  assert.equal((await post('/share', form(valid), { 'Sec-Fetch-Site': 'cross-site' })).status, 403);
});

test('submission stays private until approved, then can be removed completely', async () => {
  const jpeg = await sharp({ create: { width: 20, height: 10, channels: 3, background: '#ff0' } })
    .jpeg().withExif({ IFD0: { Copyright: 'secret' }, IFD3: { GPSLatitudeRef: 'N' } }).toBuffer();
  assert.ok((await sharp(jpeg).metadata()).exif);
  const response = await send({ ...valid, p7: new File([jpeg], 'a.jpg', { type: 'image/jpeg' }) });
  assert.equal(response.status, 201);
  const { reference } = await response.json();
  assert.equal(mails.length, 1, 'owner is told, and a failing mail server does not break sending');
  assert.equal(mails[0].to, 'owner@example.org');
  assert.doesNotMatch(mails[0].text + mails[0].subject, /coffee/);
  assert.equal(mails[0].text.includes(reference), false);

  const [row] = repo.list('pending');
  const diary = repo.find(row.id);
  assert.equal(diary.entries[0].body, '  coffee\n\n<script>alert(1)</script>  ', 'words are not rewritten');
  const photoUrl = `/photos/${diary.photos[0].id}`;
  const pageUrl = `/tuesday/${diary.public_id}`;
  assert.equal((await get(pageUrl)).status, 404);
  assert.equal((await get(photoUrl)).status, 404);
  assert.equal((await get('/archive').then((r) => r.text())).includes(diary.public_id), false);

  assert.equal((await get('/admin')).status, 302);
  assert.equal((await get('/admin/export.json')).status, 302);
  assert.equal((await admin(`/admin/s/${row.id}/status`, { status: 'approved' })).status, 302);
  assert.equal(repo.find(row.id).status, 'pending', 'no session, no change');
  const login = await post('/admin/login', new URLSearchParams({ password: 'test-password' }));
  cookie = login.headers.get('set-cookie').split(';')[0];
  assert.equal((await get(`/admin/s/${row.id}`, { cookie })).status, 200);
  await admin(`/admin/s/${row.id}/status`, { status: 'approved' });

  const html = await (await get(pageUrl)).text();
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<script>alert/);
  const served = Buffer.from(await (await get(photoUrl)).arrayBuffer());
  assert.equal((await sharp(served).metadata()).exif, undefined, 'EXIF removed');
  assert.match(await (await get('/hours/7')).text(), /coffee/);
  assert.equal((await get('/random')).headers.get('location'), pageUrl);

  await admin(`/admin/s/${row.id}/translations`, { language: 'de', kind: 'machine', h7: 'Kaffee' });
  const [translation] = repo.find(row.id).translations;
  assert.match(await (await get(`${pageUrl}?view=${translation.id}&lang=en`)).text(), /Kaffee/);

  const exported = await (await get('/admin/export.json', { cookie })).text();
  assert.doesNotMatch(exported, /ref_hash/);
  assert.equal(exported.includes(reference), false);

  assert.equal((await post('/removal', new URLSearchParams({ reference: 'AAAA-BBBB' }))).status, 404);
  assert.equal((await post('/removal', new URLSearchParams({ reference: reference.toLowerCase() }))).status, 200);
  assert.equal(repo.removalRequests().length, 1);
  assert.equal(mails.length, 2);

  // backup: needs the password, and yields a database plus photo files
  assert.equal((await get('/admin/backup.db')).status, 302);
  const target = join(dir, 'backups');
  const env = { ...process.env, BACKUP_URL: base, BACKUP_PASSWORD: 'test-password', BACKUP_DIR: target };
  const backup = () => promisify(execFile)(process.execPath, ['scripts/backup.js'], { env });
  await backup();
  await backup();
  const runs = (await readdir(target)).sort();
  assert.equal(runs.length, 2);
  assert.equal((await readdir(join(target, runs[1], 'photos'))).length, 1);
  const copy = new DatabaseSync(join(target, runs[1], 'tuesdays.db'));
  assert.equal(copy.prepare('SELECT count(*) n FROM submissions').get().n, 1);
  copy.close();

  await admin(`/admin/s/${row.id}/status`, { status: 'unpublished' });
  assert.equal((await get(pageUrl)).status, 404);
  assert.equal((await get(photoUrl)).status, 404);
  await admin(`/admin/s/${row.id}/delete`, { confirm: 'yes' });
  assert.equal(repo.find(row.id), undefined);
  assert.equal(repo.removalRequests().length, 0);
  assert.deepEqual(await readdir(join(dir, 'photos')), []);
});

test('interface languages have the same keys and every page renders', async () => {
  const { locales } = await import('../src/i18n.js');
  for (const [code, strings] of Object.entries(locales)) {
    assert.deepEqual(Object.keys(strings).sort(), Object.keys(locales.en).sort(), code);
    for (const path of ['/', '/share', '/about', '/privacy', '/legal', '/removal', '/archive', '/hours/3']) {
      assert.equal((await get(`${path}?lang=${code}`)).status, 200, path);
    }
  }
});
