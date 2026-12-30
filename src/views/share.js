import { html, markdown } from '../html.js';
import { locales } from '../i18n.js';
import { layout } from './layout.js';
import { HOURS } from '../submissions.js';
import { clock, languageName } from './public.js';

const DIARY_LANGUAGES = ['en', 'de', 'ru', 'ar', 'bn', 'es', 'fa', 'fr', 'he', 'hi', 'id', 'it', 'ja', 'ko', 'nl', 'pl', 'pt', 'sw', 'tr', 'uk', 'ur', 'vi', 'zh'];

const lastTuesday = () => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 5) % 7 || 7));
  return d.toISOString().slice(0, 10);
};

export function share(locals, consent) {
  const { t, lang } = locals;
  const field = (name, type = 'text', extra = '') => html`<label>${t(`field.${name}`)}
    <input name="${name}" type="${type}" maxlength="120" dir="auto" ${extra}></label>`;
  const strings = Object.fromEntries(['share.saved', 'share.notSaved', 'share.sending', 'share.remove', 'share.clearConfirm',
    'share.photoLost', 'share.close', 'share.previewTitle', 'error.generic', 'error.size', 'error.date', 'error.consent', 'error.empty',
    'done.title', 'done.text', 'done.keep', 'nav.removal'].map((k) => [k, t(k)]));
  const accept = 'image/jpeg,image/png,image/webp';

  return layout(locals, { title: t('nav.share'), script: '/js/share.js', body: html`
    <h1>${t('home.share')}</h1>
    <p>${t('share.intro')}</p>
    <p class="hint">${t('share.draftNote')}</p>
    <form id="diary" method="post" action="/share" enctype="multipart/form-data" data-strings="${JSON.stringify(strings)}">
      <fieldset><legend>${t('share.about')}</legend>
        <p class="hint">${t('share.optional')}</p>
        ${field('name')}${field('age', 'number', html`min="0" max="130"`)}${field('occupation')}${field('city')}${field('country')}
        <label>${t('field.language')}<select name="language"><option value="">—</option>
          ${DIARY_LANGUAGES.map((c) => html`<option value="${c}">${locales[c]?.name || languageName(c, lang)}</option>`)}</select></label>
      </fieldset>
      <label class="date">${t('field.date')}<input name="date" type="date" required value="${lastTuesday()}" min="1900-01-02" step="7"></label>

      <ol class="timeline edit">${HOURS.map((h) => html`<li><time id="t${h}">${clock(h)}</time><div>
        <textarea name="h${h}" rows="1" dir="auto" maxlength="20000" aria-labelledby="t${h}"></textarea>
        <label class="upload"><span class="title">${t('field.photo')}</span><span class="pick">${t('share.pickOne')}</span><input type="file" name="p${h}" accept="${accept}"></label>
        <div class="thumbs" data-for="p${h}"></div></div></li>`)}</ol>

      <label>${t('field.extra')}<textarea name="extra" rows="5" dir="auto" maxlength="50000"></textarea></label>
      <label class="upload"><span class="title">${t('field.gallery')}</span><span class="pick">${t('share.pickMany')}</span><input type="file" name="gallery" accept="${accept}" multiple></label>
      <div class="thumbs" data-for="gallery"></div>

      <p class="trap" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off"></label></p>

      <div class="consent">${markdown(consent)}
        <label class="check"><input type="checkbox" name="consent" value="yes" required> <span>${t('share.consent')}</span></label>
        <p><a href="/privacy" target="_blank">${t('nav.privacy')}</a></p>
      </div>
      <p id="status" role="status"></p>
      <p class="actions"><button type="button" id="preview" hidden>${t('share.preview')}</button>
        <button class="button">${t('share.submit')}</button>
        <button type="button" id="clear" class="quiet" hidden>${t('share.clear')}</button></p>
    </form>
    <dialog id="preview-dialog"></dialog>` });
}

export function confirmation(locals, reference) {
  const { t } = locals;
  return layout(locals, { body: html`<div class="prose"><h1>${t('done.title')}</h1><p>${t('done.text')}</p>
    <p class="reference">${reference}</p><p>${t('done.keep')}</p><p><a href="/removal">${t('nav.removal')}</a></p></div>` });
}

export const failed = (locals, key) => layout(locals, {
  body: html`<div class="prose"><h1>${locals.t(`error.${key}`)}</h1><p><a href="/share">${locals.t('share.back')}</a></p></div>` });
