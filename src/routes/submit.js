import { Router } from 'express';
import multer from 'multer';
import { page } from '../i18n.js';
import { rateLimit } from '../security.js';
import { HOURS, InputError } from '../submissions.js';
import * as view from '../views/share.js';

const MB = 1024 * 1024;

export function submitRoutes({ config, repo, notify }) {
  const router = Router();
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * MB, files: 36, fields: 60, fieldSize: 200 * 1024 },
  }).fields([...HOURS.map((h) => ({ name: `p${h}`, maxCount: 1 })), { name: 'gallery', maxCount: 12 }]);

  router.get('/share', (req, res) => res.send(view.share(res.locals, page(res.locals.lang, 'consent'))));

  const fail = (req, res, key, status = 400) => (req.accepts(['html', 'json']) === 'json'
    ? res.status(status).json({ error: res.locals.t(`error.${key}`) })
    : res.status(status).send(view.failed(res.locals, key)));

  const limitSize = (req, res, next) => (Number(req.get('content-length')) > 80 * MB ? fail(req, res, 'size', 413) : next());

  router.post('/share', rateLimit(config.submitLimit), limitSize, (req, res, next) => {
    upload(req, res, async (uploadError) => {
      if (uploadError) return fail(req, res, uploadError instanceof multer.MulterError ? 'size' : 'generic');
      try {
        const body = req.body || {};
        // honeypot: people never see this field, so anything in it comes from a bot
        if (body.website) return fail(req, res, 'generic');
        const { reference } = await repo.create(body, req.files || {},
          { locale: res.locals.lang, statement: page(res.locals.lang, 'consent') });
        notify('submission');
        res.set('Cache-Control', 'no-store');
        if (req.accepts(['html', 'json']) === 'json') return res.status(201).json({ reference });
        res.status(201).send(view.confirmation(res.locals, reference));
      } catch (error) {
        if (error instanceof InputError) return fail(req, res, error.message);
        next(error);
      }
    });
  });

  return router;
}
