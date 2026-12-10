// Pointer-event drag and drop for board cards (mouse/pen; touch keeps native scrolling).
import { h } from './dom.js';

const THRESHOLD_PX = 6;

/** Where would a card dropped at the pointer land? */
function locate(x, y) {
  const column = document.elementFromPoint(x, y)?.closest('.column[data-status]');
  if (!column || column.closest('.is-skeleton')) return null;
  const cards = [...column.querySelectorAll('.card:not(.is-dragging)')];
  const before = cards.find((c) => {
    const r = c.getBoundingClientRect();
    return y < r.top + r.height / 2;
  });
  return { column, status: column.dataset.status, before, beforeId: before?.dataset.id ?? null };
}

function startDrag(card, down) {
  const rect = card.getBoundingClientRect();
  const ghost = card.cloneNode(true);
  for (const attr of ['data-id', 'data-fk', 'data-action', 'role', 'tabindex']) ghost.removeAttribute(attr);
  ghost.classList.add('drag-ghost');
  ghost.setAttribute('aria-hidden', 'true');
  ghost.style.width = `${rect.width}px`;
  const line = h('li', { class: 'drop-line', 'aria-hidden': 'true' });
  let target = null;

  document.body.append(ghost);
  document.body.classList.add('is-dragging');
  card.classList.add('is-dragging');

  const clearTarget = () => {
    target?.column.classList.remove('is-drop-target');
    line.remove();
  };

  return {
    move(e) {
      ghost.style.transform = `translate(${e.clientX - (down.clientX - rect.left)}px, ${e.clientY - (down.clientY - rect.top)}px)`;
      clearTarget();
      target = locate(e.clientX, e.clientY);
      if (!target) return;
      target.column.classList.add('is-drop-target');
      const list = target.column.querySelector('.cards');
      if (target.before) list.insertBefore(line, target.before);
      else list.append(line);
    },
    /** Tears the drag down and returns the drop target (or null). */
    end() {
      const result = target;
      clearTarget();
      ghost.remove();
      card.classList.remove('is-dragging');
      document.body.classList.remove('is-dragging');
      return result;
    },
  };
}

/** `onDrop(id, status, beforeId)` fires once for a completed drag. Esc cancels. */
export function enableDrag(root, onDrop) {
  root.addEventListener('pointerdown', (down) => {
    const card = down.target.closest('.card[data-id]');
    if (!card || down.button !== 0 || down.pointerType === 'touch') return;

    let drag = null;
    const finish = (commit) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('keydown', onKey, true);
      if (!drag) return;
      const drop = drag.end();
      // The browser still fires a click after the pointer is released; keep it from selecting.
      const swallow = (e) => e.stopPropagation();
      window.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', swallow, true), 0);
      if (commit && drop) onDrop(card.dataset.id, drop.status, drop.beforeId);
    };
    const onMove = (e) => {
      if (!drag && Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < THRESHOLD_PX) return;
      drag ??= startDrag(card, down);
      drag.move(e);
    };
    const onUp = () => finish(true);
    const onCancel = () => finish(false);
    const onKey = (e) => e.key === 'Escape' && finish(false);

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('keydown', onKey, true);
  });
}
