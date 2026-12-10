// Keyboard shortcuts: key -> command resolution is pure; bindKeys wires it to the document.

export const isMac = /Mac|iPhone|iPad/.test(navigator.platform ?? '');
export const modLabel = isMac ? '⌘' : 'Ctrl';
export const isMod = (e) => (isMac ? e.metaKey : e.ctrlKey);

export const SHORTCUTS = [
  { keys: ['C'], desc: 'Create issue' },
  { keys: ['J', 'K'], desc: 'Next / previous issue' },
  { keys: ['H', 'L'], desc: 'Previous / next column' },
  { keys: ['Enter'], desc: 'Open selected issue' },
  { keys: ['E'], desc: 'Edit selected issue' },
  { keys: ['X'], desc: 'Delete selected issue' },
  { keys: ['S'], desc: 'Cycle status of selected issue' },
  { keys: ['0', '…', '4'], desc: 'Set priority (0 none, 1 urgent … 4 low)' },
  { keys: ['[', ']'], desc: 'Move selected issue to previous / next status' },
  { keys: ['/'], desc: 'Focus search' },
  { keys: ['V', `${modLabel}+B`], desc: 'Toggle board / list view' },
  { keys: [`${modLabel}+K`], desc: 'Command palette' },
  { keys: [`${modLabel}+Z`], desc: 'Undo' },
  { keys: [`Shift+${modLabel}+Z`], desc: 'Redo' },
  { keys: ['?'], desc: 'Show this help' },
  { keys: ['Esc'], desc: 'Close the topmost layer' },
];

const PLAIN = {
  c: ['create'], j: ['nextIssue'], k: ['prevIssue'], h: ['prevColumn'], l: ['nextColumn'],
  Enter: ['open'], e: ['edit'], x: ['remove'], s: ['cycleStatus'],
  '[': ['shiftStatus', -1], ']': ['shiftStatus', 1],
  '/': ['focusSearch'], v: ['toggleView'], '?': ['help'], Escape: ['escape'],
};

/** Returns [commandName, arg?] for a keydown event, or null when it is not a shortcut. */
export function resolveKey(e) {
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (isMod(e) && !e.altKey) {
    if (key === 'k') return ['palette'];
    if (key === 'z') return [e.shiftKey ? 'redo' : 'undo'];
    if (key === 'b') return ['toggleView'];
    return null;
  }
  if (e.metaKey || e.ctrlKey || e.altKey) return null;
  if (/^[0-4]$/.test(key)) return ['setPriority', Number(key)];
  return PLAIN[key] ?? null;
}

const isTyping = (el) => Boolean(el?.closest?.('input, textarea, select, [contenteditable="true"]'));
const ALWAYS = new Set(['palette', 'escape']); // allowed while a text field has focus

export function bindKeys(commands, isBlocked) {
  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.isComposing) return;
    const hit = resolveKey(e);
    if (!hit) return;
    const [name, arg] = hit;
    if (isTyping(e.target) && !ALWAYS.has(name)) return;
    if (isBlocked()) return;
    // Enter on a focused button/tab must activate it, not open the selected issue.
    if (name === 'open' && e.target.closest('button, a, [role="tab"]')) return;
    e.preventDefault();
    commands[name]?.(arg);
  });
}
