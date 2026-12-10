// Pure state, actions and selectors. No DOM, no storage, no clock (callers pass `now`).

export const STATUSES = [
  { id: 'backlog', label: 'Backlog' },
  { id: 'todo', label: 'Todo' },
  { id: 'in_progress', label: 'In progress' },
  { id: 'done', label: 'Done' },
];

export const PRIORITIES = [
  { id: 0, label: 'No priority' },
  { id: 1, label: 'Urgent' },
  { id: 2, label: 'High' },
  { id: 3, label: 'Medium' },
  { id: 4, label: 'Low' },
];

export const MAX_TITLE = 120;

const STATUS_IDS = STATUSES.map((s) => s.id);
const byOrder = (a, b) => a.order - b.order;

export const initialState = () => ({ seq: 0, issues: [], prefs: { view: 'board' } });

// ---------- normalisation ----------

export function cleanLabels(labels = []) {
  const seen = new Set();
  return labels
    .map((l) => String(l).trim())
    .filter((l) => {
      const key = l.toLowerCase();
      if (!l || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

export function cleanFields(f) {
  const priority = Number(f.priority);
  return {
    title: String(f.title ?? '').trim().slice(0, MAX_TITLE),
    description: String(f.description ?? ''),
    status: STATUS_IDS.includes(f.status) ? f.status : 'todo',
    priority: PRIORITIES.some((p) => p.id === priority) ? priority : 0,
    labels: cleanLabels(f.labels),
  };
}

const sameFields = (a, b) =>
  a.title === b.title &&
  a.description === b.description &&
  a.status === b.status &&
  a.priority === b.priority &&
  a.labels.join('\n') === b.labels.join('\n');

const nextOrder = (issues, status) =>
  1 + Math.max(0, ...issues.filter((i) => i.status === status).map((i) => i.order));

function newIssue(seq, fields, order, now) {
  return { id: `i${seq}`, key: `RB-${seq}`, ...fields, createdAt: now, updatedAt: now, order };
}

// ---------- sample data ----------

const SAMPLE = [
  { title: 'Draft onboarding checklist', status: 'backlog', priority: 3, labels: ['docs'] },
  { title: 'Write release notes', status: 'backlog', priority: 0, labels: [] },
  { title: 'Add keyboard shortcut help', status: 'todo', priority: 3, labels: ['ui'] },
  { title: 'Crash when title is empty', status: 'todo', priority: 1, labels: ['bug'] },
  { title: 'Fix card flicker while dragging', status: 'in_progress', priority: 2, labels: ['bug', 'ui'] },
  { title: 'Review colour contrast', status: 'in_progress', priority: 3, labels: ['ui', 'a11y'] },
  { title: 'Persist view preference', status: 'done', priority: 4, labels: ['infra'] },
  { title: 'Set up CI smoke test', status: 'done', priority: 2, labels: ['infra'] },
];

function addSample(state, now) {
  let seq = state.seq;
  const issues = [...state.issues];
  SAMPLE.forEach((s, i) => {
    const fields = cleanFields(s);
    const issue = newIssue(++seq, fields, nextOrder(issues, fields.status), now);
    issue.createdAt = issue.updatedAt = now - (SAMPLE.length - i) * 3_600_000;
    issues.push(issue);
  });
  return { ...state, seq, issues };
}

// ---------- reducer ----------

function move(state, { id, status, beforeId = null, now }) {
  const issue = state.issues.find((i) => i.id === id);
  if (!issue || !STATUS_IDS.includes(status)) return state;
  const column = state.issues.filter((i) => i.status === status && i.id !== id).sort(byOrder);
  const at = beforeId ? column.findIndex((i) => i.id === beforeId) : -1;
  column.splice(at < 0 ? column.length : at, 0, issue);

  const before = state.issues.filter((i) => i.status === status).sort(byOrder).map((i) => i.id);
  if (issue.status === status && before.join() === column.map((i) => i.id).join()) return state;

  const orders = new Map(column.map((c, index) => [c.id, index + 1]));
  const issues = state.issues.map((i) => {
    if (!orders.has(i.id)) return i;
    return i.id === id
      ? { ...i, status, order: orders.get(i.id), updatedAt: now }
      : { ...i, order: orders.get(i.id) };
  });
  return { ...state, issues };
}

function update(state, { id, fields, now }) {
  const current = state.issues.find((i) => i.id === id);
  if (!current) return state;
  const next = cleanFields({ ...current, ...fields });
  if (!next.title || sameFields(next, current)) return state;
  const order = next.status === current.status ? current.order : nextOrder(state.issues, next.status);
  const issues = state.issues.map((i) => (i.id === id ? { ...i, ...next, order, updatedAt: now } : i));
  return { ...state, issues };
}

export function reducer(state, action) {
  switch (action.type) {
    case 'create': {
      const fields = cleanFields(action.fields);
      if (!fields.title) return state;
      const seq = state.seq + 1;
      const issue = newIssue(seq, fields, nextOrder(state.issues, fields.status), action.now);
      return { ...state, seq, issues: [...state.issues, issue] };
    }
    case 'update':
      return update(state, action);
    case 'move':
      return move(state, action);
    case 'remove':
      return state.issues.some((i) => i.id === action.id)
        ? { ...state, issues: state.issues.filter((i) => i.id !== action.id) }
        : state;
    case 'restore':
      return state.issues.some((i) => i.id === action.issue.id)
        ? state
        : { ...state, issues: [...state.issues, action.issue] };
    case 'loadSample':
      return addSample(state, action.now);
    case 'clear':
      return state.issues.length ? { ...state, issues: [] } : state;
    case 'setView':
      return state.prefs.view === action.view ? state : { ...state, prefs: { ...state.prefs, view: action.view } };
    case 'replace': {
      const { doc } = action;
      return { seq: doc.seq, issues: doc.issues, prefs: { view: doc.prefs?.view === 'list' ? 'list' : 'board' } };
    }
    default:
      return state;
  }
}

// ---------- selectors ----------

export function filterIssues(issues, { q = '', p = null, labels = [] }) {
  const needle = q.trim().toLowerCase();
  return issues.filter(
    (i) =>
      (p === null || i.priority === p) &&
      labels.every((l) => i.labels.some((x) => x.toLowerCase() === l.toLowerCase())) &&
      (!needle || [i.title, i.key, ...i.labels].some((t) => t.toLowerCase().includes(needle))),
  );
}

export function groupByStatus(issues) {
  return Object.fromEntries(
    STATUS_IDS.map((id) => [id, issues.filter((i) => i.status === id).sort(byOrder)]),
  );
}

const priorityRank = (p) => (p === 0 ? 5 : p); // "none" sorts last

export function sortIssues(issues, sort) {
  const newest = (a, b) => b.updatedAt - a.updatedAt;
  const cmp = sort === 'updated' ? newest : (a, b) => priorityRank(a.priority) - priorityRank(b.priority) || newest(a, b);
  return [...issues].sort(cmp);
}

export const allLabels = (issues) =>
  [...new Set(issues.flatMap((i) => i.labels))].sort((a, b) => a.localeCompare(b));
