// Command palette: combobox input + listbox, subsequence ("fuzzy") ranking.
import { h, nextId } from './dom.js';
import { openLayer } from './layers.js';

const MAX_RESULTS = 12;
const MAX_IDLE_ISSUES = 8;

/** Subsequence score (higher is better); -1 when `query` is not a subsequence of `text`. */
export function fuzzyScore(query, text) {
  const q = query.toLowerCase().replace(/\s+/g, '');
  const t = text.toLowerCase();
  let score = 0;
  let from = 0;
  let prev = -2;
  for (const ch of q) {
    const at = t.indexOf(ch, from);
    if (at < 0) return -1;
    const wordStart = at === 0 || ' -_'.includes(t[at - 1]);
    score += 1 + (at === prev + 1 ? 3 : 0) + (wordStart ? 2 : 0);
    prev = at;
    from = at + 1;
  }
  return score - t.length * 0.01;
}

export function rank(items, query) {
  if (!query.trim()) {
    return [...items.filter((i) => i.kind === 'Command'), ...items.filter((i) => i.kind !== 'Command').slice(0, MAX_IDLE_ISSUES)];
  }
  return items
    .map((item, index) => ({ item, index, score: fuzzyScore(query, item.search ?? item.label) }))
    .filter((r) => r.score >= 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, MAX_RESULTS)
    .map((r) => r.item);
}

/** `getItems()` -> [{label, detail, kind, search?, run}]. Choosing an item closes the palette, then runs it. */
export function createPalette(getItems) {
  return {
    open() {
      const items = getItems();
      const listId = nextId('palette-list');
      let results = [];
      let active = 0;

      const empty = h('p', { class: 'palette-empty', hidden: true }, 'No matches');
      const list = h('ul', { id: listId, role: 'listbox', 'aria-label': 'Results' });
      const input = h('input', {
        type: 'text', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': listId, 'aria-autocomplete': 'list',
        'aria-label': 'Command palette', placeholder: 'Type a command or issue…', autocomplete: 'off', spellcheck: 'false',
        oninput: refresh,
        onkeydown: (e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (results.length) setActive((active + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length);
          } else if (e.key === 'Enter') {
            e.preventDefault();
            choose(active);
          }
        },
      });

      function setActive(index) {
        active = index;
        [...list.children].forEach((li, i) => li.setAttribute('aria-selected', String(i === index)));
        if (results.length) input.setAttribute('aria-activedescendant', `${listId}-${index}`);
        else input.removeAttribute('aria-activedescendant');
        list.children[index]?.scrollIntoView({ block: 'nearest' });
      }
      function refresh() {
        results = rank(items, input.value);
        list.replaceChildren(
          ...results.map((item, i) =>
            h('li', { id: `${listId}-${i}`, role: 'option', 'aria-selected': 'false', onmousemove: () => i !== active && setActive(i), onclick: () => choose(i) },
              h('span', { class: 'palette-label' }, item.label),
              h('span', { class: 'palette-detail' }, item.detail ?? item.kind)),
          ),
        );
        empty.hidden = results.length > 0;
        setActive(0);
      }
      function choose(index) {
        const item = results[index];
        if (!item) return;
        layer.close();
        item.run();
      }

      const layer = openLayer({ label: 'Command palette', className: 'palette', content: [input, list, empty], initialFocus: input, align: 'top' });
      refresh();
    },
  };
}
