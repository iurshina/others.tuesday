// The unfinished diary lives only in this browser: words in localStorage, photos in IndexedDB.
const KEY = 'tuesday-draft';

export function loadText() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
}

export function saveText(changes) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...loadText(), ...changes })); return true; } catch { return false; }
}

let database;
const open = () => (database ||= new Promise((resolve, reject) => {
  const request = indexedDB.open(KEY, 1);
  request.onupgradeneeded = () => request.result.createObjectStore('photos');
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
}));

async function photoStore(mode, action) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('photos', mode);
    const request = action(tx.objectStore('photos'));
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

// Stored as raw bytes: some Safari modes refuse File objects in IndexedDB.
export async function loadPhotos(field) {
  const stored = (await photoStore('readonly', (s) => s.get(field))) || [];
  return stored.map(({ bytes, name, type }) => new File([bytes], name, { type }));
}

export async function savePhotos(field, files) {
  const stored = await Promise.all(files.map(async (f) => ({ bytes: await f.arrayBuffer(), name: f.name, type: f.type })));
  await photoStore('readwrite', (s) => (stored.length ? s.put(stored, field) : s.delete(field)));
}

export async function clearDraft() {
  try { localStorage.removeItem(KEY); } catch { /* storage unavailable */ }
  try { await photoStore('readwrite', (s) => s.clear()); } catch { /* storage unavailable */ }
}
