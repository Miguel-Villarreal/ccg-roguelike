// Where Workshop edits are kept.
//  - On the shared page: in the page's own database ("cloud"), one document per edited item,
//    so edits survive reloads and devices and a Claude thread can read them and copy them into the repo.
//  - Anywhere else (for example a local server): in this browser only ("local").
// The shipped data files are never changed from here.
import { LISTS } from '../engine/content.js';

const LOCAL_KEY = 'ccg-workshop-edits';
let db = null;
let mode = 'local';
const timeout = (ms, value) => new Promise((r) => setTimeout(() => r(value), ms));

export async function init() {
  try {
    if (window.claude && typeof window.claude.use === 'function') {
      db = await Promise.race([window.claude.use('db'), timeout(8000, null)]);
    }
  } catch { db = null; }
  mode = db ? 'cloud' : 'local';
  return mode;
}
export const getMode = () => mode;

function readLocal() {
  try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}'); } catch { return {}; }
}
function writeLocal(edits) {
  try { localStorage.setItem(LOCAL_KEY, JSON.stringify(edits)); return true; } catch { return false; }
}

// Returns { edits, ok }. ok is false when the cloud store did not answer; the game then runs on shipped data
// and the Workshop refuses to save, so a slow connection can never overwrite real edits with stale ones.
export async function loadEdits() {
  if (mode === 'local') return { edits: readLocal(), ok: true };
  try {
    const names = [...LISTS, 'config'];
    const snaps = await Promise.race([
      Promise.all(names.map((n) => db.collection(n).get())),
      timeout(10000, null),
    ]);
    if (!snaps) return { edits: {}, ok: false };
    const edits = {};
    snaps.forEach((snap, i) => {
      edits[names[i]] = {};
      for (const d of snap.docs) if (d.exists) edits[names[i]][d.id] = JSON.parse(JSON.stringify(d.data()));
    });
    return { edits, ok: true };
  } catch { return { edits: {}, ok: false }; }
}

// One write at a time per document: each save waits for the previous save of the same item.
const chains = new Map();
function queue(key, job) {
  const next = (chains.get(key) || Promise.resolve()).catch(() => {}).then(job);
  chains.set(key, next);
  return next;
}

// body === null removes the edit (the item goes back to its shipped version).
export function save(collection, id, body) {
  if (mode === 'local') {
    const edits = readLocal();
    edits[collection] = edits[collection] || {};
    if (body === null) delete edits[collection][id]; else edits[collection][id] = body;
    return writeLocal(edits) ? Promise.resolve() : Promise.reject(new Error('This browser refused to store the edit.'));
  }
  return queue(`${collection}/${id}`, () => {
    const ref = db.doc(`${collection}/${id}`);
    return body === null ? ref.delete() : ref.set(JSON.parse(JSON.stringify(body)));
  });
}
