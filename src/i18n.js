import { readdirSync, readFileSync } from 'node:fs';
import { cookies } from './security.js';

const dir = new URL('../locales/', import.meta.url);
const content = new URL('../content/', import.meta.url);

/** Adding a language = adding locales/<code>.json (and, optionally, content/<code>/*.md). */
export const locales = Object.fromEntries(readdirSync(dir).filter((f) => f.endsWith('.json'))
  .map((f) => [f.slice(0, -5), JSON.parse(readFileSync(new URL(f, dir), 'utf8'))]));

export function page(lang, name) {
  for (const code of [lang, 'en']) {
    try { return readFileSync(new URL(`${code}/${name}.md`, content), 'utf8'); } catch { /* fall back */ }
  }
  return '';
}

export function i18n(production) {
  return (req, res, next) => {
    const known = (l) => (l && Object.hasOwn(locales, l) ? l : null);
    const chosen = known(req.query.lang);
    const lang = chosen || known(cookies(req).lang) || req.acceptsLanguages(...Object.keys(locales)) || 'en';
    const safe = known(lang) || 'en';
    if (chosen) res.cookie('lang', chosen, { maxAge: 31_536_000_000, sameSite: 'lax', secure: production });
    res.locals.lang = safe;
    res.locals.dir = locales[safe].dir || 'ltr';
    res.locals.t = (key) => locales[safe][key] ?? locales.en[key] ?? key;
    res.vary('Accept-Language');
    res.vary('Cookie');
    next();
  };
}
