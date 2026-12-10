// Rendering: toolbar sync plus the main region (skeleton, empty states, board, list).
// Pure view code: it reads a model and reports intent through `handlers`.
import { h, $, byKey } from './dom.js';
import { STATUSES, PRIORITIES, allLabels } from './reducer.js';

const labelOf = (list, id) => list.find((x) => x.id === id)?.label ?? '';
const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });

// ---------- small pieces ----------

function priorityBadge(priority) {
  if (!priority) return null;
  return h('span', { class: `prio prio-${priority}` }, labelOf(PRIORITIES, priority));
}

const labelTags = (labels) =>
  labels.length ? h('ul', { class: 'tags' }, labels.map((l) => h('li', { class: 'tag' }, l))) : null;

function cardAttrs(issue, m, extraClass) {
  const selected = issue.id === m.ui.selectedId;
  return {
    class: `${extraClass}${selected ? ' is-selected' : ''}${issue.id === m.ui.flashId ? ' is-moved' : ''}`,
    role: 'option',
    'aria-selected': String(selected),
    tabindex: issue.id === m.tabStopId ? '0' : '-1',
    'data-id': issue.id,
    'data-fk': issue.id,
    'data-action': 'select',
  };
}

function card(issue, m) {
  return h('li', cardAttrs(issue, m, 'card'),
    h('div', { class: 'card-meta' }, h('span', { class: 'issue-key' }, issue.key), priorityBadge(issue.priority)),
    h('p', { class: 'card-title' }, issue.title),
    labelTags(issue.labels));
}

function row(issue, m) {
  return h('li', cardAttrs(issue, m, 'row'),
    h('span', { class: 'issue-key' }, issue.key),
    h('span', { class: 'row-title' }, issue.title),
    h('span', { class: 'status-pill' }, labelOf(STATUSES, issue.status)),
    h('span', { class: 'row-priority' }, priorityBadge(issue.priority)),
    labelTags(issue.labels) ?? h('span'),
    h('time', { class: 'row-date', datetime: new Date(issue.updatedAt).toISOString() }, dateFormat.format(issue.updatedAt)));
}

// ---------- main region ----------

function skeleton() {
  const column = (s) =>
    h('section', { class: `column${s.id === 'todo' ? ' is-active' : ''}` },
      h('header', { class: 'column-head' }, h('div', { class: 'shimmer shimmer-title' })),
      h('div', { class: 'cards' }, [0, 1, 2].map(() =>
        h('div', { class: 'card shimmer-card' },
          h('div', { class: 'shimmer shimmer-line' }),
          h('div', { class: 'shimmer shimmer-line short' })))));
  return h('div', { class: 'board is-skeleton', 'aria-busy': 'true', 'data-testid': 'skeleton' },
    h('p', { class: 'sr-only', role: 'status' }, 'Loading issues…'),
    STATUSES.map(column));
}

function emptyBoard() {
  return h('section', { class: 'empty', 'data-testid': 'empty-board' },
    h('h2', {}, 'No issues yet'),
    h('p', { class: 'muted' }, 'Create your first issue, or start from a small sample set.'),
    h('div', { class: 'empty-actions' },
      h('button', { type: 'button', class: 'btn btn-primary', 'data-action': 'create', 'data-fk': 'empty-create' }, 'Create issue (C)'),
      h('button', { type: 'button', class: 'btn', 'data-action': 'sample', 'data-fk': 'empty-sample' }, 'Load sample data')));
}

function noResults(filters) {
  const searching = filters.q.trim() !== '';
  return h('section', { class: 'empty', 'data-testid': 'no-results' },
    h('h2', {}, searching ? `No issues match “${filters.q}”` : 'No issues match these filters'),
    h('div', { class: 'empty-actions' },
      searching
        ? h('button', { type: 'button', class: 'btn', 'data-action': 'clear-search', 'data-fk': 'clear-search' }, 'Clear search')
        : h('button', { type: 'button', class: 'btn', 'data-action': 'clear-filters', 'data-fk': 'clear-filters' }, 'Clear filters')));
}

function statusTabs(m) {
  return h('div', { class: 'status-tabs', role: 'tablist', 'aria-label': 'Status' },
    STATUSES.map((s) =>
      h('button', {
        type: 'button', role: 'tab', class: 'tab', 'aria-selected': String(s.id === m.ui.tab),
        'data-action': 'tab', 'data-status': s.id, 'data-fk': `tab-${s.id}`,
      }, h('span', {}, s.label), h('span', { class: 'count' }, String(m.columns[s.id].length)))));
}

function column(status, m) {
  const items = m.columns[status.id];
  return h('section', {
    class: `column${status.id === m.ui.tab ? ' is-active' : ''}`, 'data-status': status.id, 'aria-labelledby': `col-${status.id}`,
  },
  h('header', { class: 'column-head' },
    h('h2', { id: `col-${status.id}` }, status.label),
    h('span', { class: 'count' }, String(items.length))),
  h('ul', { class: 'cards', role: 'listbox', 'aria-label': `${status.label} issues` }, items.map((i) => card(i, m))),
  items.length ? null : h('p', { class: 'column-empty' }, 'No issues'));
}

const boardView = (m) => [statusTabs(m), h('div', { class: 'board', 'data-testid': 'board' }, STATUSES.map((s) => column(s, m)))];

function listView(m) {
  return h('div', { class: 'list', 'data-testid': 'list' },
    h('div', { class: 'list-head', 'aria-hidden': 'true' },
      ['Key', 'Title', 'Status', 'Priority', 'Labels', 'Updated'].map((t) => h('span', {}, t))),
    h('ul', { class: 'rows', role: 'listbox', 'aria-label': 'Issues' }, m.sorted.map((i) => row(i, m))));
}

function mainContent(m) {
  if (!m.ready) return [skeleton()];
  if (!m.state.issues.length) return [emptyBoard()];
  if (!m.visible.length) return [noResults(m.filters)];
  return m.view === 'list' ? [listView(m)] : boardView(m);
}

// ---------- shell ----------

/** Replace children but keep keyboard focus on the same logical element (`data-fk`). */
function rerender(container, nodes) {
  const focusKey = container.contains(document.activeElement) ? document.activeElement.dataset.fk : null;
  container.replaceChildren(...nodes);
  if (focusKey) $(byKey(focusKey), container)?.focus({ preventScroll: true });
}

export function createUI(handlers) {
  const el = {
    main: $('#main'), search: $('#search'), priority: $('#filter-priority'), sort: $('#sort'),
    labels: $('#label-filters'), view: $('#btn-view'), undo: $('#btn-undo'), redo: $('#btn-redo'),
    banner: $('#banner'),
  };

  el.priority.append(
    h('option', { value: '' }, 'All priorities'),
    ...[1, 2, 3, 4, 0].map((p) => h('option', { value: String(p) }, labelOf(PRIORITIES, p))),
  );
  el.sort.append(h('option', { value: 'priority' }, 'Sort: priority'), h('option', { value: 'updated' }, 'Sort: updated'));

  el.search.addEventListener('input', () => handlers.search(el.search.value));
  el.priority.addEventListener('change', () => handlers.filterPriority(el.priority.value));
  el.sort.addEventListener('change', () => handlers.sort(el.sort.value));
  document.addEventListener('click', (e) => {
    // Resolve targets first: handling a click re-renders (and detaches) the clicked card.
    const action = e.target.closest('[data-action]');
    const issue = e.detail === 2 && e.target.closest('#main [data-id]');
    if (action) handlers.action(action.dataset.action, action);
    if (issue) handlers.open(issue.dataset.id);
  });

  function syncToolbar(m) {
    if (el.search.value !== m.filters.q) el.search.value = m.filters.q;
    el.priority.value = m.filters.p === null ? '' : String(m.filters.p);
    el.sort.hidden = m.view !== 'list';
    el.sort.value = m.sort;
    el.view.replaceChildren(m.view === 'board' ? 'List view' : 'Board view', ' ', h('kbd', {}, 'V'));
    el.undo.disabled = !m.canUndo;
    el.redo.disabled = !m.canRedo;
    el.banner.hidden = !m.notice;
    const labels = allLabels(m.state.issues);
    el.labels.hidden = labels.length === 0;
    rerender(el.labels, labels.map((label) =>
      h('button', {
        type: 'button', class: 'chip-btn', 'aria-pressed': String(m.filters.labels.includes(label)),
        'data-action': 'toggle-label', 'data-label': label, 'data-fk': `label-${label}`,
      }, label)));
  }

  return {
    render(m) {
      syncToolbar(m);
      rerender(el.main, mainContent(m));
    },
    focusCard(id) {
      const card = $(`[data-id="${CSS.escape(id)}"]`, el.main);
      card?.focus({ preventScroll: true });
      card?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    },
    focusSearch() {
      el.search.focus();
      el.search.select();
    },
    blurSearch: () => document.activeElement === el.search && el.search.blur(),
  };
}
