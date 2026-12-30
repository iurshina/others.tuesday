import { loadText, saveText, loadPhotos, savePhotos, clearDraft } from './draft.js';

const form = document.getElementById('diary');
const status = document.getElementById('status');
const dialog = document.getElementById('preview-dialog');
const strings = JSON.parse(form.dataset.strings);
const textFields = [...form.elements].filter((el) => el.name && !['file', 'checkbox', 'submit', 'button'].includes(el.type) && el.name !== 'website');
const photos = new Map(); // field name -> File[]; the source of truth for what gets sent

const node = (tag, props = {}, ...children) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
};

const thumb = (file, alt) => {
  const img = node('img', { src: URL.createObjectURL(file), alt, className: 'photo' });
  img.onload = () => URL.revokeObjectURL(img.src);
  return img;
};

async function setPhotos(field, files) {
  photos.set(field, files);
  const box = form.querySelector(`.thumbs[data-for="${field}"]`);
  box.replaceChildren(...files.map((file, i) => node('figure', {}, thumb(file, file.name),
    node('button', { type: 'button', className: 'quiet', textContent: strings['share.remove'],
      onclick: () => setPhotos(field, photos.get(field).filter((_, j) => j !== i)) }))));
  try { await savePhotos(field, files); } catch { status.textContent = strings['share.photoLost']; }
}

// Browsers label file buttons in their own language, so show our translated one instead.
form.classList.add('js');

const draft = loadText();
for (const el of textFields) {
  if (draft[el.name] !== undefined) el.value = draft[el.name];
  el.addEventListener('input', () => {
    status.textContent = saveText({ [el.name]: el.value }) ? strings['share.saved'] : strings['share.notSaved'];
  });
}

for (const input of form.querySelectorAll('input[type=file]')) {
  input.addEventListener('change', () => {
    const chosen = [...input.files];
    const files = input.multiple ? [...(photos.get(input.name) || []), ...chosen].slice(0, 12) : chosen;
    input.value = '';
    if (files.length) setPhotos(input.name, files);
  });
  loadPhotos(input.name).then((files) => files.length && setPhotos(input.name, files)).catch(() => {});
}

function preview() {
  const value = (name) => form.elements[name].value;
  const words = (text) => node('p', { className: 'words', dir: 'auto', textContent: text });
  const items = [];
  for (let h = 0; h < 24; h++) {
    const files = photos.get(`p${h}`) || [];
    if (!value(`h${h}`).trim() && !files.length) continue;
    items.push(node('li', {}, node('time', { textContent: `${String(h).padStart(2, '0')}:00` }),
      node('div', {}, words(value(`h${h}`)), ...files.map((f) => thumb(f, '')))));
  }
  dialog.replaceChildren(
    node('button', { type: 'button', textContent: strings['share.close'], onclick: () => dialog.close() }),
    node('h2', { textContent: strings['share.previewTitle'] }),
    node('p', { textContent: value('date') }),
    node('p', { dir: 'auto', textContent: ['name', 'age', 'occupation', 'city', 'country'].map(value).filter(Boolean).join(', ') }),
    node('ol', { className: 'timeline' }, ...items),
    words(value('extra')),
    node('div', { className: 'gallery' }, ...(photos.get('gallery') || []).map((f) => thumb(f, ''))),
  );
  dialog.showModal();
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = form.querySelector('button:not([type=button])');
  const data = new FormData(form);
  for (const input of form.querySelectorAll('input[type=file]')) data.delete(input.name);
  for (const [field, files] of photos) for (const file of files) data.append(field, file, file.name);
  button.disabled = true;
  status.textContent = strings['share.sending'];
  try {
    const response = await fetch('/share', { method: 'POST', body: data, headers: { Accept: 'application/json' } });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || strings[response.status === 413 ? 'error.size' : 'error.generic']);
    await clearDraft();
    const done = node('div', { className: 'prose' },
      node('h1', { textContent: strings['done.title'] }),
      node('p', { textContent: strings['done.text'] }),
      node('p', { className: 'reference', textContent: result.reference }),
      node('p', { textContent: strings['done.keep'] }),
      node('p', {}, node('a', { href: '/removal', textContent: strings['nav.removal'] })));
    document.querySelector('main').replaceChildren(done);
    window.scrollTo(0, 0);
  } catch (error) {
    status.textContent = error instanceof TypeError ? strings['error.generic'] : error.message;
    button.disabled = false;
  }
});

const previewButton = document.getElementById('preview');
const clearButton = document.getElementById('clear');
previewButton.hidden = clearButton.hidden = false;
previewButton.addEventListener('click', preview);
clearButton.addEventListener('click', async () => {
  if (!confirm(strings['share.clearConfirm'])) return;
  await clearDraft();
  location.reload();
});

await import('./grow.js');
