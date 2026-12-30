import { loadText, saveText } from './draft.js';

const draft = loadText();
for (const area of document.querySelectorAll('[data-draft]')) {
  area.value = draft[area.dataset.draft] || '';
  area.addEventListener('input', () => saveText({ [area.dataset.draft]: area.value }));
}

await import('./grow.js');
