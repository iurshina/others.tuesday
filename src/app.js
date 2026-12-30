import express from 'express';
import { fileURLToPath } from 'node:url';
import { openDatabase } from './db.js';
import { createStorage } from './storage.js';
import { createRepository } from './submissions.js';
import { headers, sameOrigin, adminSession } from './security.js';
import { i18n } from './i18n.js';
import { createNotifier } from './notify.js';
import { publicRoutes } from './routes/public.js';
import { submitRoutes } from './routes/submit.js';
import { adminRoutes } from './routes/admin.js';
import { messagePage } from './views/public.js';

export async function createApp(config, { mailTransport } = {}) {
  const db = openDatabase(config.dataDir);
  const storage = await createStorage(config);
  const repo = createRepository(db, storage);
  const session = adminSession(config);
  const notify = createNotifier(config, mailTransport);
  const context = { config, repo, storage, session, notify };

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);
  app.use(headers(config.production), sameOrigin);
  app.use(express.static(fileURLToPath(new URL('../public/', import.meta.url))));
  app.use(i18n(config.production));
  app.use('/admin', express.urlencoded({ extended: false, limit: '3mb' }), adminRoutes(context));
  app.use(submitRoutes(context));
  app.use(publicRoutes(context));
  app.use((req, res) => res.status(404).send(messagePage(res.locals, 'notFound')));
  app.use((error, req, res, next) => {
    console.error(error.stack); // never logs request bodies
    if (res.headersSent) return next(error);
    res.status(error.status || 500).send(messagePage(res.locals, 'serverError'));
  });
  return { app, db, repo };
}
