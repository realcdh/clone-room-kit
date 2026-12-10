// Wire-up: state, history, persistence, URL hash, commands and the boot sequence.
import { reducer, initialState, STATUSES, filterIssues, groupByStatus, sortIssues } from './reducer.js';
import { createAdapter, toDoc, watchExternal } from './store.js';
import { createHistory } from './history.js';
import { createUI } from './ui.js';
import { bindKeys, modLabel } from './keys.js';
import { createPalette } from './palette.js';
import { openIssueDialog, confirmDialog, openHelpDialog } from './dialogs.js';
import { hasOpenLayer } from './layers.js';
import { toast } from './toast.js';
import { enableDrag } from './dnd.js';

const adapter = createAdapter({ delayMs: new URLSearchParams(location.search).get('slow') === '1' ? 800 : 0 });
const history = createHistory(100);
const STATUS_IDS = STATUSES.map((s) => s.id);

let state = initialState();
let filters = { q: '', p: null, labels: [] };
const nav = { selectedId: null, tab: 'todo', sort: 'priority', flashId: null };
let derived = { visible: [], columns: groupByStatus([]), sorted: [] };
let ready = false;
let notice = null;

// ---------- URL hash (#q=&p=&l=&view=) ----------

function readHash() {
  const params = new URLSearchParams(location.hash.slice(1));
  const p = params.get('p');
  const view = params.get('view');
  return {
    filters: {
      q: params.get('q') ?? '',
      p: p !== null && /^[0-4]$/.test(p) ? Number(p) : null,
      labels: (params.get('l') ?? '').split(',').filter(Boolean),
    },
    view: view === 'list' || view === 'board' ? view : null,
  };
}

function writeHash() {
  const params = new URLSearchParams();
  if (filters.q) params.set('q', filters.q);
  if (filters.p !== null) params.set('p', String(filters.p));
  if (filters.labels.length) params.set('l', filters.labels.join(','));
  if (state.prefs.view !== 'board') params.set('view', state.prefs.view);
  const hash = params.toString();
  window.history.replaceState(null, '', `${location.pathname}${location.search}${hash ? `#${hash}` : ''}`);
}

// ---------- state + rendering ----------

const snapshot = (s) => ({ seq: s.seq, issues: s.issues });
const issueById = (id) => state.issues.find((i) => i.id === id);
const selected = () => issueById(nav.selectedId);
const firstNonEmpty = () => STATUS_IDS.find((id) => derived.columns[id].length);

function paint() {
  if (nav.selectedId && !selected()) nav.selectedId = null;
  const visible = filterIssues(state.issues, filters);
  derived = { visible, columns: groupByStatus(visible), sorted: sortIssues(visible, nav.sort) };
  const inView = state.prefs.view === 'list' ? derived.sorted : derived.columns[nav.tab];
  const tabStop = inView.find((i) => i.id === nav.selectedId) ?? inView[0];
  board.render({
    ready, state, filters, notice, ui: nav, sort: nav.sort, view: state.prefs.view, tabStopId: tabStop?.id,
    canUndo: history.canUndo, canRedo: history.canRedo, ...derived,
  });
  nav.flashId = null;
}

function onSaveError(error) {
  toast({
    kind: 'error',
    ttl: 8000,
    message: error?.name === 'QuotaExceededError' ? 'Could not save — storage is full' : 'Could not save — storage is unavailable',
  });
}

/** Apply an action; undoable ones are recorded in history. Returns true when state changed. */
function dispatch(action, { undoable = true } = {}) {
  const next = reducer(state, action);
  if (next === state) return false;
  if (undoable) history.push(snapshot(state));
  state = next;
  adapter.save(toDoc(state)).catch(onSaveError);
  return true;
}

function commit(action, options) {
  dispatch(action, options);
  paint();
}

function stepHistory(direction) {
  const snap = history[direction](snapshot(state));
  if (!snap) return;
  state = { ...state, ...snap };
  adapter.save(toDoc(state)).catch(onSaveError);
  paint();
}

function setFilters(patch) {
  filters = { ...filters, ...patch };
  writeHash();
  fixTab();
  paint();
}

/** After filtering, make sure a small-screen user is not left on an empty column. */
function fixTab() {
  const columns = groupByStatus(filterIssues(state.issues, filters));
  if (!columns[nav.tab].length) nav.tab = STATUS_IDS.find((id) => columns[id].length) ?? nav.tab;
}

// ---------- selection ----------

function select(id) {
  nav.selectedId = id;
  const issue = selected();
  if (issue) nav.tab = issue.status;
  paint();
  if (id) board.focusCard(id);
}

const navList = () => (state.prefs.view === 'list' ? derived.sorted : derived.columns[nav.tab]);

function moveSelection(step) {
  let list = navList();
  if (!list.length && state.prefs.view === 'board' && firstNonEmpty()) list = derived.columns[firstNonEmpty()];
  if (!list.length) return;
  const index = list.findIndex((i) => i.id === nav.selectedId);
  const next = index < 0 ? (step > 0 ? 0 : list.length - 1) : Math.min(Math.max(index + step, 0), list.length - 1);
  select(list[next].id);
}

function moveColumn(direction) {
  if (state.prefs.view !== 'board') return;
  const here = STATUS_IDS.indexOf(nav.tab);
  const row = Math.max(0, derived.columns[nav.tab].findIndex((i) => i.id === nav.selectedId));
  for (let c = here + direction; c >= 0 && c < STATUS_IDS.length; c += direction) {
    const list = derived.columns[STATUS_IDS[c]];
    if (list.length) return select(list[Math.min(row, list.length - 1)].id);
  }
}

// ---------- commands (shared by keys, palette and buttons) ----------

const withSelected = (fn) => () => {
  const issue = selected();
  if (issue) fn(issue);
};

/** Select an issue and flag it for the "moved" animation on the next paint. */
function reveal(id, status) {
  nav.selectedId = id;
  nav.flashId = id;
  nav.tab = status;
}

function openEditor(issue) {
  openIssueDialog({
    issue,
    onSubmit(fields) {
      if (issue) return commit({ type: 'update', id: issue.id, fields, now: Date.now() });
      const id = `i${state.seq + 1}`;
      reveal(id, fields.status);
      commit({ type: 'create', fields, now: Date.now() });
      board.focusCard(id);
    },
  });
}

function changeIssue(issue, fields) {
  reveal(issue.id, fields.status ?? issue.status);
  commit({ type: 'update', id: issue.id, fields, now: Date.now() });
  board.focusCard(issue.id);
}

function removeIssue(issue) {
  const list = navList();
  const at = list.findIndex((i) => i.id === issue.id);
  const neighbour = list[at + 1] ?? list[at - 1] ?? null;
  nav.selectedId = neighbour?.id ?? null;
  commit({ type: 'remove', id: issue.id });
  if (neighbour) board.focusCard(neighbour.id);
  toast({
    message: `Deleted ${issue.key}`,
    actionLabel: 'Undo',
    onAction: () => {
      reveal(issue.id, issue.status);
      commit({ type: 'restore', issue });
      board.focusCard(issue.id);
    },
  });
}

function toggleView() {
  commit({ type: 'setView', view: state.prefs.view === 'board' ? 'list' : 'board' }, { undoable: false });
  writeHash();
}

function jumpTo(id) {
  if (!derived.visible.some((i) => i.id === id)) {
    filters = { q: '', p: null, labels: [] };
    writeHash();
  }
  select(id);
}

async function clearAll() {
  if (!state.issues.length) return toast({ message: 'Nothing to clear' });
  const count = state.issues.length;
  const ok = await confirmDialog({
    title: 'Clear all issues?',
    message: `This removes ${count} ${count === 1 ? 'issue' : 'issues'}. You can undo with ${modLabel}+Z.`,
    confirmLabel: 'Clear all',
    danger: true,
  });
  if (ok) commit({ type: 'clear' });
}

const commands = {
  create: () => openEditor(null),
  open: withSelected(openEditor),
  edit: withSelected(openEditor),
  remove: withSelected(removeIssue),
  nextIssue: () => moveSelection(1),
  prevIssue: () => moveSelection(-1),
  nextColumn: () => moveColumn(1),
  prevColumn: () => moveColumn(-1),
  cycleStatus: withSelected((i) => changeIssue(i, { status: STATUS_IDS[(STATUS_IDS.indexOf(i.status) + 1) % STATUS_IDS.length] })),
  setPriority: (p) => withSelected((i) => changeIssue(i, { priority: p }))(),
  shiftStatus: (step) =>
    withSelected((i) => {
      const status = STATUS_IDS[STATUS_IDS.indexOf(i.status) + step];
      if (status) changeIssue(i, { status });
    })(),
  toggleView,
  loadSample: () => commit({ type: 'loadSample', now: Date.now() }),
  clearAll,
  undo: () => stepHistory('undo'),
  redo: () => stepHistory('redo'),
  help: openHelpDialog,
  palette: () => palette.open(),
  focusSearch: () => board.focusSearch(),
  escape: () => board.blurSearch(),
};

const palette = createPalette(() => [
  { label: 'Create issue', kind: 'Command', detail: 'C', run: commands.create },
  { label: 'Toggle view', kind: 'Command', detail: 'V', run: commands.toggleView },
  { label: 'Load sample data', kind: 'Command', run: commands.loadSample },
  { label: 'Clear all issues', kind: 'Command', run: commands.clearAll },
  { label: 'Show shortcuts', kind: 'Command', detail: '?', run: commands.help },
  ...state.issues.map((i) => ({
    label: `${i.key}  ${i.title}`,
    search: `${i.key} ${i.title} ${i.labels.join(' ')}`,
    kind: 'Issue',
    detail: STATUSES.find((s) => s.id === i.status).label,
    run: () => jumpTo(i.id),
  })),
]);

// ---------- UI intents ----------

const actions = {
  create: commands.create,
  sample: commands.loadSample,
  undo: commands.undo,
  redo: commands.redo,
  help: commands.help,
  'toggle-view': commands.toggleView,
  'clear-search': () => setFilters({ q: '' }),
  'clear-filters': () => setFilters({ q: '', p: null, labels: [] }),
  'dismiss-notice': () => {
    notice = null;
    paint();
  },
  tab(el) {
    nav.tab = el.dataset.status;
    if (selected()?.status !== nav.tab) nav.selectedId = null;
    paint();
  },
  select: (el) => select(el.closest('[data-id]').dataset.id),
  'toggle-label'(el) {
    const label = el.dataset.label;
    const labels = filters.labels.includes(label) ? filters.labels.filter((l) => l !== label) : [...filters.labels, label];
    setFilters({ labels });
  },
};

const board = createUI({
  action: (name, el) => actions[name]?.(el),
  search: (q) => setFilters({ q }),
  filterPriority: (value) => setFilters({ p: value === '' ? null : Number(value) }),
  sort(value) {
    nav.sort = value;
    paint();
  },
  open: (id) => openEditor(issueById(id)),
});

// ---------- boot ----------

function applyHash() {
  const hash = readHash();
  filters = hash.filters;
  if (hash.view) state = reducer(state, { type: 'setView', view: hash.view });
}

async function boot() {
  bindKeys(commands, () => hasOpenLayer() || !ready);
  enableDrag(document.getElementById('main'), (id, status, beforeId) => {
    reveal(id, status);
    commit({ type: 'move', id, status, beforeId, now: Date.now() });
    board.focusCard(id);
  });
  window.addEventListener('hashchange', () => {
    applyHash();
    paint();
  });
  paint(); // skeleton while the adapter hydrates

  try {
    const loaded = await adapter.load();
    state = reducer(state, { type: 'replace', doc: loaded.doc });
    notice = loaded.notice;
  } catch (error) {
    toast({ kind: 'error', message: 'Could not read saved data', ttl: 8000 });
  }
  applyHash();
  nav.tab = STATUS_IDS.find((id) => state.issues.some((i) => i.status === id)) ?? 'todo';
  ready = true;
  fixTab();
  paint();

  watchExternal((doc) => {
    state = reducer(state, { type: 'replace', doc });
    history.clear();
    paint();
  });
}

boot();
