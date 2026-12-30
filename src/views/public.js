import { html, markdown } from '../html.js';
import { locales } from '../i18n.js';
import { layout } from './layout.js';
import { HOURS, AGE_GROUPS } from '../submissions.js';

export const clock = (h) => `${String(h).padStart(2, '0')}:00`;
export const formatDate = (date, lang) => new Intl.DateTimeFormat(lang, { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
export const languageName = (code, lang) => new Intl.DisplayNames([lang], { type: 'language' }).of(code);

const bio = (d, t) => [d.name || t('diary.anonymous'), d.age ?? '', d.occupation, d.city, d.country].filter((v) => v !== null && v !== '').join(', ');

export const photo = (p, alt) => html`<img class="photo" src="/photos/${p.id}" width="${p.width}" height="${p.height}" alt="${alt}" loading="lazy">`;

export function home(locals) {
  const { t } = locals;
  return layout(locals, { home: true, art: true, script: '/js/home.js', body: html`
    <h1 class="question">${t('home.questionBefore')} <span class="stroke">${t('home.questionMark')}</span></h1>
    <p class="note">${t('home.note')}</p>
    <form class="hours-start" action="/share">
      ${[0, 1, 2].map((h) => html`<label><span>${clock(h)}</span><textarea rows="1" data-draft="h${h}" dir="auto"></textarea></label>`)}
      <p><a href="/share">${t('home.continue')}</a></p>
    </form>
    <section class="intro">
      <h2>Other People's Tuesdays</h2>
      <p class="lead">${t('home.lead')}</p>
      <p>${t('home.description')}</p>
      <p class="actions"><a class="button" href="/random">${t('home.read')}</a> <a class="button" href="/share">${t('home.share')}</a></p>
    </section>` });
}

const select = (name, label, options, value, t, show = (v) => v) => html`<label>${label}
  <select name="${name}"><option value="">${t('filter.any')}</option>
  ${options.map((o) => html`<option value="${o}" ${String(o) === value ? html`selected` : ''}>${show(o)}</option>`)}</select></label>`;

const filterForm = ({ t, lang }, action, f, facets) => html`<details class="filters" ${Object.values(f).some(Boolean) ? html`open` : ''}>
  <summary>${t('filter.title')}</summary>
  <form action="${action}">
    ${select('country', t('field.country'), facets.country, f.country, t)}
    ${select('age', t('filter.age'), Object.keys(AGE_GROUPS), f.age, t, (v) => t(`age.${v}`))}
    ${select('occupation', t('field.occupation'), facets.occupation, f.occupation, t)}
    ${select('language', t('filter.language'), facets.language, f.language, t, (v) => languageName(v, lang))}
    ${select('date', t('field.date'), facets.date, f.date, t, (v) => formatDate(v, lang))}
    <button>${t('filter.apply')}</button>
  </form></details>`;

const tabs = (t, current) => html`<p class="tabs">
  <a href="/archive" ${current === 'person' ? html`aria-current="page"` : ''}>${t('archive.byPerson')}</a>
  <a href="/hours" ${current === 'hour' ? html`aria-current="page"` : ''}>${t('archive.byHour')}</a></p>`;

export function archive(locals, diaries, f, facets) {
  const { t, lang } = locals;
  return layout(locals, { title: t('archive.title'), body: html`
    <h1>${t('archive.title')}</h1>${tabs(t, 'person')}${filterForm(locals, '/archive', f, facets)}
    ${diaries.length ? html`<ul class="index">${diaries.map((d) => html`<li><a href="/tuesday/${d.public_id}">
      <bdi>${bio(d, t)}</bdi><span>${formatDate(d.tuesday, lang)}</span></a></li>`)}</ul>` : html`<p>${t('archive.empty')}</p>`}` });
}

export function byHour(locals, hour, diaries, f, facets) {
  const { t, lang } = locals;
  const query = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
  return layout(locals, { title: clock(hour), body: html`
    <h1>${clock(hour)}</h1>${tabs(t, 'hour')}
    <p class="clock">${HOURS.map((h) => html`<a href="/hours/${h}${query ? `?${query}` : ''}" ${h === hour ? html`aria-current="page"` : ''}>${String(h).padStart(2, '0')}</a> `)}</p>
    <p class="hint">${t('archive.localTime')}</p>${filterForm(locals, `/hours/${hour}`, f, facets)}
    ${diaries.length ? diaries.map((d) => html`<article class="moment">
      ${d.entries.filter((e) => e.hour === hour).map((e) => html`<p class="words" dir="auto" lang="${d.language || ''}">${e.body}</p>`)}
      ${d.photos.filter((p) => p.hour === hour).map((p) => photo(p, clock(hour)))}
      <p class="by"><a href="/tuesday/${d.public_id}"><bdi>${bio(d, t)}</bdi> · ${formatDate(d.tuesday, lang)}</a></p>
    </article>`) : html`<p>${t('archive.empty')}</p>`}` });
}

export function diary(locals, d, translation) {
  const { t, lang } = locals;
  const words = translation ? translation.entries : Object.fromEntries(d.entries.map((e) => [e.hour, e.body]));
  const extra = translation ? translation.extra : d.extra;
  const textLang = translation ? translation.language : d.language || '';
  const rtl = locales[textLang]?.dir;
  const hours = HOURS.filter((h) => words[h] || d.photos.some((p) => p.hour === h));
  const gallery = d.photos.filter((p) => p.hour === null);
  const paragraph = (body) => html`<p class="words" lang="${textLang}" dir="${rtl || 'auto'}">${body}</p>`;
  return layout(locals, { title: formatDate(d.tuesday, lang), body: html`
    <article>
      <h1>${formatDate(d.tuesday, lang)}</h1>
      <p class="by"><bdi>${bio(d, t)}</bdi></p>
      ${d.translations.length ? html`<p class="tabs">
        <a href="/tuesday/${d.public_id}" ${translation ? '' : html`aria-current="page"`}>${t('diary.original')}</a>
        ${d.translations.map((tr) => html`<a href="?view=${tr.id}" ${tr === translation ? html`aria-current="page"` : ''}>${languageName(tr.language, lang)} (${t(`diary.${tr.kind}`)})</a>`)}</p>` : ''}
      ${translation?.kind === 'machine' ? html`<p class="hint">${t('diary.machineNotice')}</p>` : ''}
      <ol class="timeline">${hours.map((h) => html`<li><time>${clock(h)}</time><div>
        ${words[h] ? paragraph(words[h]) : ''}
        ${d.photos.filter((p) => p.hour === h).map((p) => photo(p, clock(h)))}</div></li>`)}</ol>
      ${extra ? html`<section><h2>${t('diary.extra')}</h2>${paragraph(extra)}</section>` : ''}
      ${gallery.length ? html`<section class="gallery">${gallery.map((p) => photo(p, t('field.gallery')))}</section>` : ''}
    </article>
    <p class="actions"><a class="button" href="/random?not=${d.public_id}">${t('diary.another')}</a> <a href="/archive">${t('archive.title')}</a></p>` });
}

export function about(locals, source, config) {
  const { t } = locals;
  return layout(locals, { title: t('nav.about'), art: true, body: html`<div class="prose">${markdown(source)}
    ${config.authorLinks.length ? html`<ul>${config.authorLinks.map(([label, url]) => html`<li><a href="${url}">${label}</a></li>`)}</ul>` : ''}
    <p>${t('about.contact')}: ${config.contactEmail ? html`<a href="mailto:${config.contactEmail}">${config.contactEmail}</a>` : '[CONTACT_EMAIL]'}</p>
    <p><a href="/privacy">${t('nav.privacy')}</a></p></div>` });
}

export const textPage = (locals, source, config) => layout(locals, {
  body: html`<div class="prose">${markdown(source.replaceAll('{{contact}}', config.contactEmail || '[CONTACT_EMAIL]'))}</div>` });

export function removal(locals, result) {
  const { t } = locals;
  return layout(locals, { title: t('nav.removal'), body: html`<div class="prose"><h1>${t('nav.removal')}</h1>
    ${result ? html`<p role="status"><strong>${t(result)}</strong></p>` : ''}
    <p>${t('removal.intro')}</p>
    <form method="post" action="/removal" class="stack">
      <label>${t('removal.reference')}<input name="reference" required maxlength="40" autocomplete="off"></label>
      <label>${t('removal.message')}<textarea name="message" rows="4" maxlength="2000" dir="auto"></textarea></label>
      <button class="button">${t('removal.send')}</button>
    </form></div>` });
}

export const messagePage = (locals, key) => (locals.t
  ? layout(locals, { body: html`<div class="prose"><h1>${locals.t(key)}</h1><p><a href="/">Other People's Tuesdays</a></p></div>` })
  : 'Something went wrong.');
