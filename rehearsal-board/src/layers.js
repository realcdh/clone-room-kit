// Layer stack: dialogs, confirms and the palette share focus trapping, Esc and focus return.
import { h, $, focusables } from './dom.js';

const stack = [];

export const hasOpenLayer = () => stack.length > 0;

function rememberFocus() {
  const el = document.activeElement;
  return { el, id: el?.closest?.('[data-id]')?.dataset.id };
}

function restoreFocus({ el, id }) {
  if (el?.isConnected && el !== document.body) return el.focus({ preventScroll: true });
  // The opener was re-rendered (e.g. a card): find its replacement, else fall back to the board.
  const card = id && document.querySelector(`[data-id="${CSS.escape(id)}"]`);
  return (card ?? $('#main'))?.focus({ preventScroll: true });
}

/**
 * Mounts `content` in a modal panel on top of the page.
 * `onEscape` runs on Esc/backdrop click (default: close). Returns {panel, close}.
 */
export function openLayer({ role = 'dialog', label, labelledBy, className = '', content, onEscape, initialFocus, align = 'center' }) {
  const opener = rememberFocus();
  const panel = h(
    'div',
    { class: `dialog ${className}`.trim(), role, 'aria-modal': 'true', 'aria-label': label, 'aria-labelledby': labelledBy },
    content,
  );
  const overlay = h(
    'div',
    { class: `overlay overlay-${align}`, onmousedown: (e) => e.target === overlay && layer.onEscape() },
    panel,
  );
  const layer = {
    panel,
    onEscape: onEscape ?? (() => layer.close()),
    close() {
      const index = stack.indexOf(layer);
      if (index < 0) return;
      stack.splice(index, 1);
      overlay.remove();
      restoreFocus(opener);
    },
  };
  $('#layers').append(overlay);
  stack.push(layer);
  (initialFocus ?? focusables(panel)[0])?.focus();
  return layer;
}

function trapTab(event, panel) {
  const items = focusables(panel);
  if (!items.length) return event.preventDefault();
  const first = items[0];
  const last = items[items.length - 1];
  const active = document.activeElement;
  if (!panel.contains(active)) {
    event.preventDefault();
    first.focus();
  } else if (event.shiftKey && active === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  }
}

// Capture phase so the topmost layer wins before any page-level shortcut sees the key.
document.addEventListener(
  'keydown',
  (event) => {
    const top = stack[stack.length - 1];
    if (!top) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      top.onEscape();
    } else if (event.key === 'Tab') {
      trapTab(event, top.panel);
    }
  },
  true,
);
