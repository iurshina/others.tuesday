import { randomBytes } from 'node:crypto';

export function loadConfig(env = process.env) {
  const production = env.NODE_ENV === 'production';
  if (production && (!env.ADMIN_PASSWORD || env.ADMIN_PASSWORD.length < 12 || !env.SESSION_SECRET))
    throw new Error('In production set SESSION_SECRET and an ADMIN_PASSWORD of at least 12 characters.');
  return {
    production,
    port: Number(env.PORT || 3000),
    dataDir: env.DATA_DIR || 'data',
    adminPassword: env.ADMIN_PASSWORD || '',
    sessionSecret: env.SESSION_SECRET || randomBytes(32).toString('hex'),
    trustProxy: Number(env.TRUST_PROXY || 0),
    contactEmail: env.CONTACT_EMAIL || '',
    // "Label|https://…, Label|https://…"
    authorLinks: (env.AUTHOR_LINKS || '').split(',').map((s) => s.split('|').map((p) => p.trim()))
      .filter(([label, url]) => label && /^https?:\/\//.test(url || '')),
    baseUrl: (env.BASE_URL || `http://localhost:${env.PORT || 3000}`).replace(/\/$/, ''),
    mail: { smtpUrl: env.SMTP_URL || '', to: env.NOTIFY_EMAIL || '', from: env.MAIL_FROM || env.NOTIFY_EMAIL || '' },
    storage: env.STORAGE || 'local',
    s3: { bucket: env.S3_BUCKET, region: env.S3_REGION || 'auto', endpoint: env.S3_ENDPOINT || undefined },
    submitLimit: Number(env.SUBMIT_LIMIT_PER_HOUR || 5),
  };
}
