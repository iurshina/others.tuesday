import { html } from '../html.js';
import { locales } from '../i18n.js';

const short = (code) => code[0].toUpperCase() + code.slice(1);

const languages = (lang, t) => html`<details class="lang">
  <summary aria-label="${t('nav.language')}">${short(lang)}</summary>
  <ul>${Object.entries(locales).map(([code, l]) => html`<li><a href="?lang=${code}" lang="${code}" ${code === lang ? html`aria-current="true"` : ''}>${l.name}</a></li>`)}</ul>
</details>`;

export function layout({ lang, dir, t }, { title, body, home = false, art = false, script }) {
  return String(html`<!doctype html>
<html lang="${lang}" dir="${dir}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title ? `${title} · ` : ''}Other People's Tuesdays</title>
  <meta name="description" content="${t('home.description')}">
  <link rel="icon" href="/favicon.svg"><link rel="stylesheet" href="/css/site.css">
  ${script ? html`<script type="module" src="${script}"></script>` : ''}
</head>
<body class="${home ? 'home' : ''}">
  <header class="top">
    ${home ? '' : html`<nav>
      <a class="brand" href="/">Other People's Tuesdays</a>
      <a href="/random">${t('nav.read')}</a>
      <a href="/share">${t('nav.share')}</a>
      <a href="/about">${t('nav.about')}</a>
    </nav>`}
    ${languages(lang, t)}
  </header>
  <main>${body}</main>
  <footer class="${art ? 'art' : ''}">
    ${art ? html`<img class="brush" src="/art/toothbrush.webp" alt="" width="185" height="410">
      <img class="cup" src="/art/cup.webp" alt="" width="640" height="700">` : ''}
    <p>${home ? html`<a class="about" href="/about">${t('home.aboutBefore')} <mark>${t('home.aboutMark')}</mark></a>` : ''}
      <span class="small"><a href="/privacy">${t('nav.privacy')}</a> <a href="/legal">${t('nav.legal')}</a> <a href="/removal">${t('nav.removal')}</a></span></p>
  </footer>
</body>
</html>`);
}
