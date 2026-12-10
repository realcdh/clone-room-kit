// Toasts live in a polite aria-live region; an optional action (e.g. Undo) is a real button.
import { h, $ } from './dom.js';

const LEAVE_MS = 160;

export function toast({ message, actionLabel, onAction, ttl = 5000, kind = 'info' }) {
  const host = $('#toasts');
  // Same message again (e.g. repeated save errors) replaces the old toast instead of stacking.
  for (const old of host.children) if (old.dataset.message === message) old.remove();

  let timer;
  const dismiss = () => {
    clearTimeout(timer);
    el.classList.add('is-leaving');
    setTimeout(() => el.remove(), LEAVE_MS);
  };
  const action =
    actionLabel &&
    h('button', { type: 'button', class: 'toast-action', onclick: () => { dismiss(); onAction?.(); } }, actionLabel);
  const el = h(
    'div',
    { class: `toast toast-${kind}`, 'data-message': message },
    h('span', {}, action ? `${message} ·` : message),
    action && ' ',
    action,
  );
  host.append(el);
  timer = setTimeout(dismiss, ttl);
  return dismiss;
}
