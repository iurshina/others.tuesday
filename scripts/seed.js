// Development only: adds clearly fictional diaries.
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';

const config = loadConfig();
if (config.production) throw new Error('Never seed a production database with invented diaries.');
const { repo, db } = await createApp(config);
const consent = { locale: 'en', statement: 'Fictional test data' };
const people = [
  { name: '[FICTIONAL] Test Person A', language: 'en', country: 'Testland', h7: '[Fictional] Tea. The window is stuck again.', h13: '[Fictional] Soup.', h22: '[Fictional] Bed.' },
  { name: '[FICTIONAL] Testperson B', language: 'de', country: 'Testland', h7: '[Erfunden] Bus verpasst.', h13: '[Erfunden] Pause.\n\nZwei Absätze.' },
  { name: '[FICTIONAL] Тестовый человек В', language: 'ru', h2: '[Выдумано] Не спится.', h13: '[Выдумано] Гречка.' },
];
for (const p of people) {
  const { publicId } = await repo.create({ ...p, date: '2026-12-29', consent: 'yes' }, {}, consent);
  db.prepare("UPDATE submissions SET status = 'approved' WHERE public_id = ?").run(publicId);
}
console.log(`Added ${people.length} fictional diaries.`);
