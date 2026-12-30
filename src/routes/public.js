import { Router } from 'express';
import express from 'express';
import { page } from '../i18n.js';
import { rateLimit } from '../security.js';
import * as view from '../views/public.js';

export function publicRoutes({ config, repo, storage, session, notify }) {
  const router = Router();
  const filters = (q) => Object.fromEntries(['country', 'age', 'occupation', 'language', 'date']
    .map((k) => [k, typeof q[k] === 'string' ? q[k] : '']));

  router.get('/', (req, res) => res.send(view.home(res.locals)));

  router.get('/random', (req, res) => {
    const id = repo.random(String(req.query.not || ''));
    res.set('Cache-Control', 'no-store').redirect(id ? `/tuesday/${id}` : '/archive');
  });

  router.get('/archive', (req, res) => {
    const f = filters(req.query);
    res.send(view.archive(res.locals, repo.published(f), f, repo.facets()));
  });

  router.get('/hours', (req, res) => res.redirect(`/hours/${new Date().getHours()}`));
  router.get('/hours/:hour', (req, res, next) => {
    const hour = Number(req.params.hour);
    if (!Number.isInteger(hour) || hour < 0 || hour > 23) return next();
    const f = filters(req.query);
    res.send(view.byHour(res.locals, hour, repo.byHour(hour, f), f, repo.facets()));
  });

  router.get('/tuesday/:id', (req, res, next) => {
    const diary = repo.findPublished(req.params.id);
    if (!diary) return next();
    const translation = diary.translations.find((t) => String(t.id) === req.query.view);
    res.send(view.diary(res.locals, diary, translation));
  });

  router.get('/photos/:id', async (req, res, next) => {
    const photo = repo.photo(req.params.id);
    if (!photo || (photo.status !== 'approved' && !session.check(req))) return next();
    // no-cache: a removed or unpublished photo must disappear at once
    res.set('Cache-Control', photo.status === 'approved' ? 'no-cache' : 'private, no-store');
    res.type(photo.mime).send(await storage.get(photo.storage_key));
  });

  router.get('/about', (req, res) => res.send(view.about(res.locals, page(res.locals.lang, 'about'), config)));
  for (const name of ['privacy', 'legal']) {
    router.get(`/${name}`, (req, res) => res.send(view.textPage(res.locals, page(res.locals.lang, name), config)));
  }

  router.get('/removal', (req, res) => res.send(view.removal(res.locals)));
  router.post('/removal', rateLimit(10), express.urlencoded({ extended: false, limit: '20kb' }), (req, res) => {
    const found = repo.requestRemoval(req.body?.reference, req.body?.message);
    if (found) notify('removal');
    res.status(found ? 200 : 404).send(view.removal(res.locals, found ? 'removalReceived' : 'removalNotFound'));
  });

  return router;
}
