import { createHmac, timingSafeEqual } from 'node:crypto';

export function headers(production) {
  return (req, res, next) => {
    res.set({
      'Content-Security-Policy': "default-src 'self'; img-src 'self' blob: data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
      ...(production && { 'Strict-Transport-Security': 'max-age=31536000' }),
    });
    next();
  };
}

/** Refuses form posts coming from other sites. */
export function sameOrigin(req, res, next) {
  if (req.method !== 'POST') return next();
  const site = req.get('sec-fetch-site');
  const origin = req.get('origin');
  let foreign = site && site !== 'same-origin' && site !== 'none';
  if (!site && origin) foreign = URL.parse(origin)?.host !== req.get('host');
  return foreign ? res.status(403).send('Forbidden') : next();
}

/** In-memory limiter. Addresses are kept only in memory and never written to disk. */
export function rateLimit(max, windowMs = 3_600_000) {
  const hits = new Map();
  return (req, res, next) => {
    const t = Date.now();
    for (const [k, v] of hits) if (v.until < t) hits.delete(k);
    const entry = hits.get(req.ip) || { n: 0, until: t + windowMs };
    hits.set(req.ip, entry);
    if (++entry.n > max) return res.status(429).send('Too many requests. Please try again later.');
    next();
  };
}

export const cookies = (req) => Object.fromEntries((req.headers.cookie || '').split(';')
  .map((c) => c.trim().split('=')).filter(([k, v]) => k && v));

export function adminSession(config) {
  const sign = (value) => createHmac('sha256', config.sessionSecret).update(`${value}.${config.adminPassword}`).digest('hex');
  const equal = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
  const options = { httpOnly: true, sameSite: 'strict', secure: config.production, path: '/' };
  return {
    check(req) {
      const [expires, signature] = String(cookies(req).admin || '').split('.');
      return Boolean(config.adminPassword && signature && Number(expires) > Date.now() && equal(signature, sign(expires)));
    },
    login(res, password) {
      if (!config.adminPassword || !equal(sign(String(password)), sign(config.adminPassword))) return false;
      const expires = Date.now() + 8 * 3_600_000;
      res.cookie('admin', `${expires}.${sign(expires)}`, { ...options, maxAge: 8 * 3_600_000 });
      return true;
    },
    logout: (res) => res.clearCookie('admin', options),
  };
}
