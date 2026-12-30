import { html } from '../html.js';
import { HOURS } from '../submissions.js';
import { clock, photo } from './public.js';

const wrap = (body) => String(html`<!doctype html><html lang="en"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
  <title>Admin</title><link rel="icon" href="/favicon.svg"><link rel="stylesheet" href="/css/site.css"></head><body class="admin"><main>${body}</main></body></html>`);

export const login = (error) => wrap(html`<h1>Admin</h1>${error ? html`<p role="alert">${error}</p>` : ''}
  <form method="post" action="/admin/login" class="stack"><label>Password<input type="password" name="password" required autocomplete="current-password"></label>
  <button class="button">Log in</button></form>`);

export function dashboard(status, list, counts, removals) {
  return wrap(html`<h1>Submissions</h1>
    <p class="tabs">${['pending', 'approved', 'rejected', 'unpublished'].map((s) => html`<a href="/admin?status=${s}" ${s === status ? html`aria-current="page"` : ''}>${s} (${counts[s] || 0})</a>`)}</p>
    ${removals.length ? html`<h2>Removal requests</h2><ul class="index">${removals.map((r) => html`<li>
      <a href="/admin/s/${r.submission_id}">Submission ${r.submission_id} (${r.status}), requested ${r.created_at.slice(0, 10)}</a>
      ${r.message ? html`<p class="words" dir="auto">${r.message}</p>` : ''}
      <form method="post" action="/admin/removals/${r.id}/close"><button>Mark as handled</button></form></li>`)}</ul><h2>${status}</h2>` : ''}
    ${list.length ? html`<ul class="index">${list.map((s) => html`<li><a href="/admin/s/${s.id}">
      <bdi>${s.id}. ${s.name || 'Anonymous'}</bdi><span>Tuesday ${s.tuesday}, sent ${s.created_at.slice(0, 10)}</span></a></li>`)}</ul>` : html`<p>Nothing here.</p>`}
    <p><a href="/admin/export.json">Export everything (JSON)</a></p>
    <form method="post" action="/admin/logout"><button>Log out</button></form>`);
}

export function review(d, editing) {
  const original = Object.fromEntries(d.entries.map((e) => [e.hour, e.body]));
  const status = (value, label) => (d.status === value ? '' : html`<button name="status" value="${value}">${label}</button>`);
  return wrap(html`<p><a href="/admin?status=${d.status}">← Submissions</a></p>
    <h1>Submission ${d.id}: ${d.status}</h1>
    <p><bdi>${[d.name || 'Anonymous', d.age, d.occupation, d.city, d.country].filter(Boolean).join(', ')}</bdi><br>
      Tuesday ${d.tuesday} · language ${d.language || 'not stated'}<br>
      Consent: ${d.consent ? `${d.consent.given_at} (${d.consent.locale})` : 'missing'}</p>
    <ol class="timeline">${HOURS.filter((h) => original[h] || d.photos.some((p) => p.hour === h)).map((h) => html`<li><time>${clock(h)}</time><div>
      ${original[h] ? html`<p class="words" dir="auto">${original[h]}</p>` : ''}${d.photos.filter((p) => p.hour === h).map((p) => photo(p, clock(h)))}</div></li>`)}</ol>
    ${d.extra ? html`<h2>Anything else</h2><p class="words" dir="auto">${d.extra}</p>` : ''}
    <div class="gallery">${d.photos.filter((p) => p.hour === null).map((p) => photo(p, 'Gallery'))}</div>
    <form method="post" action="/admin/s/${d.id}/status" class="actions">
      ${status('approved', 'Approve and publish')}${d.status === 'approved' ? status('unpublished', 'Unpublish') : status('rejected', 'Reject')}</form>
    <form method="post" action="/admin/s/${d.id}/delete" class="actions">
      <label class="check"><input type="checkbox" name="confirm" value="yes" required> <span>Delete text and photos permanently</span></label>
      <button>Delete</button></form>

    <h2>Translations</h2>
    <p class="hint">The original is never edited. Saving the same language and type again replaces that translation.</p>
    <ul>${d.translations.map((t) => html`<li>${t.language} (${t.kind}) <a href="?translation=${t.id}#translate">edit</a>
      <form method="post" action="/admin/s/${d.id}/translations/${t.id}/delete" class="inline"><button>remove</button></form></li>`)}</ul>
    <form id="translate" method="post" action="/admin/s/${d.id}/translations" class="stack">
      <label>Language code<input name="language" required pattern="[a-z]{2,3}" value="${editing?.language || ''}"></label>
      <label>Type<select name="kind"><option value="human">human</option><option value="machine" ${editing?.kind === 'machine' ? html`selected` : ''}>machine</option></select></label>
      ${d.entries.map((e) => html`<label>${clock(e.hour)}<span class="words hint" dir="auto">${e.body}</span><textarea name="h${e.hour}" rows="2" dir="auto">${'\n'}${editing?.entries[e.hour] || ''}</textarea></label>`)}
      ${d.extra ? html`<label>Anything else<span class="words hint" dir="auto">${d.extra}</span><textarea name="extra" rows="4" dir="auto">${'\n'}${editing?.extra || ''}</textarea></label>` : ''}
      <button class="button">Save translation</button></form>`);
}
