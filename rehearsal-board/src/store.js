// Persistence behind a Promise-returning adapter: load/migrate/quarantine, save, cross-tab sync.
import { initialState, cleanFields, STATUSES } from './reducer.js';

export const KEYS = { v2: 'rb:v2', v1: 'rb:v1', corruptPrefix: 'rb:corrupt:' };
export const NOTICE_CORRUPT = 'corrupt';

export const toDoc = (state) => ({ version: 2, seq: state.seq, issues: state.issues, prefs: state.prefs });
const emptyDoc = () => toDoc(initialState());

const STATUS_IDS = new Set(STATUSES.map((s) => s.id));
const isIssue = (i) =>
  i && typeof i.id === 'string' && typeof i.key === 'string' && typeof i.title === 'string' &&
  STATUS_IDS.has(i.status) && Array.isArray(i.labels) && Number.isFinite(i.order);

/** Parse and validate a v2 document; throws when it cannot be trusted. */
export function parseDoc(raw) {
  const doc = JSON.parse(raw);
  if (doc?.version !== 2 || !Array.isArray(doc.issues) || !doc.issues.every(isIssue)) {
    throw new Error('Unrecognised document shape');
  }
  return { ...doc, seq: Number.isFinite(doc.seq) ? doc.seq : doc.issues.length };
}

/** v1 held `{issues:[{id,title,done}]}`; done maps to the "done" status. */
export function migrateV1(v1, now = Date.now()) {
  const old = Array.isArray(v1?.issues) ? v1.issues : [];
  const issues = old.map((item, index) => ({
    id: `i${index + 1}`,
    key: `RB-${index + 1}`,
    ...cleanFields({ title: String(item.title ?? '').trim() || 'Untitled', status: item.done ? 'done' : 'todo' }),
    createdAt: now,
    updatedAt: now,
    order: index + 1,
  }));
  return { ...emptyDoc(), seq: issues.length, issues };
}

function quarantine(storage, raw) {
  try {
    storage.setItem(`${KEYS.corruptPrefix}${Date.now()}`, raw);
    storage.removeItem(KEYS.v2);
  } catch {
    /* backup is best-effort; the app still starts fresh */
  }
}

function readStorage(storage) {
  const raw = storage.getItem(KEYS.v2);
  if (raw !== null) {
    try {
      return { doc: parseDoc(raw), notice: null };
    } catch {
      quarantine(storage, raw);
      return { doc: emptyDoc(), notice: NOTICE_CORRUPT };
    }
  }
  const v1 = storage.getItem(KEYS.v1);
  if (v1 !== null) {
    try {
      const doc = migrateV1(JSON.parse(v1));
      storage.setItem(KEYS.v2, JSON.stringify(doc));
      return { doc, notice: null };
    } catch {
      /* unreadable v1 data is ignored; v1 key is left untouched */
    }
  }
  return { doc: emptyDoc(), notice: null };
}

export function createAdapter({ storage = window.localStorage, delayMs = 0 } = {}) {
  return {
    async load() {
      if (delayMs) await new Promise((resolve) => setTimeout(resolve, delayMs));
      return readStorage(storage);
    },
    /** Rejects with the storage error (e.g. QuotaExceededError). */
    save: (doc) =>
      new Promise((resolve, reject) => {
        try {
          storage.setItem(KEYS.v2, JSON.stringify(doc));
          resolve();
        } catch (error) {
          reject(error);
        }
      }),
  };
}

/** Calls `onDoc` when another tab writes (or clears) the board. */
export function watchExternal(onDoc, win = window) {
  win.addEventListener('storage', (event) => {
    if (event.key !== null && event.key !== KEYS.v2) return;
    try {
      onDoc(event.newValue === null ? emptyDoc() : parseDoc(event.newValue));
    } catch {
      /* ignore unreadable writes from other tabs */
    }
  });
}
