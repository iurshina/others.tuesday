import { Router } from 'express';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { rateLimit } from '../security.js';
import { InputError } from '../submissions.js';
import * as view from '../views/admin.js';

export function adminRoutes({ repo, session }) {
  const router = Router();
  router.use((req, res, next) => { res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' }); next(); });

  router.get('/login', (req, res) => res.send(view.login()));
  router.post('/login', rateLimit(10, 900_000), (req, res) => (session.login(res, req.body?.password)
    ? res.redirect('/admin') : res.status(401).send(view.login('Wrong password.'))));

  // everything below requires a session
  router.use((req, res, next) => (session.check(req) ? next() : res.redirect('/admin/login')));

  router.post('/logout', (req, res) => { session.logout(res); res.redirect('/'); });

  router.get('/', (req, res) => {
    const status = ['pending', 'approved', 'rejected', 'unpublished'].includes(req.query.status) ? req.query.status : 'pending';
    res.send(view.dashboard(status, repo.list(status), repo.counts(), repo.removalRequests()));
  });

  router.get('/export.json', (req, res) => {
    res.attachment('tuesdays-export.json').json({ exportedAt: new Date().toISOString(), submissions: repo.exportAll() });
  });

  // a consistent copy of the whole database, safe to take while the site is running
  router.get('/backup.db', async (req, res, next) => {
    const dir = await mkdtemp(join(tmpdir(), 'backup-'));
    const file = join(dir, 'tuesdays.db');
    repo.snapshot(file);
    res.download(file, 'tuesdays.db', async (error) => {
      await rm(dir, { recursive: true, force: true });
      if (error && !res.headersSent) next(error);
    });
  });

  // for checking TRUST_PROXY after deploying: this should be your own public address
  router.get('/ip', (req, res) => res.type('text').send(req.ip));

  router.post('/removals/:id/close', (req, res) => { repo.closeRemoval(req.params.id); res.redirect('/admin'); });

  router.param('id', (req, res, next, id) => {
    if (req.path.startsWith('/removals/')) return next();
    res.locals.diary = repo.find(id);
    return res.locals.diary ? next() : res.status(404).send('Not found');
  });

  router.get('/s/:id', (req, res) => {
    const editing = res.locals.diary.translations.find((t) => String(t.id) === req.query.translation);
    res.send(view.review(res.locals.diary, editing));
  });

  router.post('/s/:id/status', (req, res) => {
    if (!['approved', 'rejected', 'unpublished'].includes(req.body?.status)) return res.status(400).send('Bad status');
    repo.setStatus(res.locals.diary.id, req.body.status);
    res.redirect(`/admin/s/${res.locals.diary.id}`);
  });

  router.post('/s/:id/delete', async (req, res) => {
    if (req.body?.confirm !== 'yes') return res.status(400).send('Tick the confirmation box to delete permanently.');
    await repo.remove(res.locals.diary.id);
    res.redirect('/admin');
  });

  router.post('/s/:id/translations', (req, res) => {
    try {
      repo.saveTranslation(res.locals.diary.id, req.body || {});
    } catch (error) {
      if (error instanceof InputError) return res.status(400).send('A translation needs a 2–3 letter language code and some text.');
      throw error;
    }
    res.redirect(`/admin/s/${res.locals.diary.id}`);
  });

  router.post('/s/:id/translations/:translation/delete', (req, res) => {
    repo.deleteTranslation(res.locals.diary.id, req.params.translation);
    res.redirect(`/admin/s/${res.locals.diary.id}`);
  });

  return router;
}
