// Sites live in IndexedDB on this device (localStorage is too small for photos).
let dbp;
const db = () => (dbp ||= new Promise((ok, no) => {
  const r = indexedDB.open('fourby', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('sites', { keyPath: 'id' });
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
}));
const run = async (mode, fn) => {
  const tx = (await db()).transaction('sites', mode);
  const req = fn(tx.objectStore('sites'));
  return new Promise((ok, no) => {
    tx.oncomplete = () => ok(req.result);
    tx.onerror = tx.onabort = () => no(tx.error);
  });
};
export const all = () => run('readonly', (s) => s.getAll());
export const get = (id) => run('readonly', (s) => s.get(id));
export const put = (site) => run('readwrite', (s) => s.put(site));
export const del = (id) => run('readwrite', (s) => s.delete(id));
