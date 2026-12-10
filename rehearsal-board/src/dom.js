// Tiny DOM helpers shared by the UI modules.

/** h('div', {class: 'x', onclick}, child, [children], 'text') */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs ?? {})) {
    if (value == null || value === false) continue;
    if (name.startsWith('on')) el.addEventListener(name.slice(2), value);
    else if (name === 'class') el.className = value;
    else el.setAttribute(name, value === true ? '' : value);
  }
  el.append(...children.flat().filter((c) => c != null && c !== false));
  return el;
}

export const $ = (selector, root = document) => root.querySelector(selector);

let counter = 0;
export const nextId = (prefix) => `${prefix}-${++counter}`;

const FOCUSABLE = 'a[href],button,input,select,textarea,[tabindex]';

export function focusables(root) {
  return [...root.querySelectorAll(FOCUSABLE)].filter(
    (el) => !el.disabled && el.tabIndex >= 0 && el.getClientRects().length > 0,
  );
}

/** Selector for an element we may need to re-find after a re-render. */
export const byKey = (key) => `[data-fk="${CSS.escape(key)}"]`;
