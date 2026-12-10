// Dialogs: issue editor, in-app confirm (never window.confirm) and shortcut help.
import { h, nextId } from './dom.js';
import { openLayer } from './layers.js';
import { STATUSES, PRIORITIES, MAX_TITLE, cleanLabels } from './reducer.js';
import { SHORTCUTS, isMod, modLabel } from './keys.js';

/** Resolves true when confirmed, false on cancel/Esc. Focus starts on the safe (cancel) button. */
export function confirmDialog({ title, message, confirmLabel, cancelLabel = 'Cancel', danger = false }) {
  return new Promise((resolve) => {
    const id = nextId('confirm');
    const finish = (answer) => {
      layer.close();
      resolve(answer);
    };
    const cancel = h('button', { type: 'button', class: 'btn', onclick: () => finish(false) }, cancelLabel);
    const confirm = h(
      'button',
      { type: 'button', class: `btn ${danger ? 'btn-danger' : 'btn-primary'}`, onclick: () => finish(true) },
      confirmLabel,
    );
    const layer = openLayer({
      role: 'alertdialog',
      labelledBy: `${id}-title`,
      className: 'confirm',
      content: [
        h('h2', { id: `${id}-title` }, title),
        h('p', { class: 'muted' }, message),
        h('div', { class: 'dialog-actions' }, cancel, confirm),
      ],
      onEscape: () => finish(false),
      initialFocus: cancel,
    });
  });
}

export function openHelpDialog() {
  const rows = SHORTCUTS.map(({ keys, desc }) =>
    h('div', { class: 'shortcut' },
      h('dt', {}, ...keys.flatMap((k, i) => [i ? ' ' : null, h('kbd', {}, k)])),
      h('dd', {}, desc)),
  );
  const close = h('button', { type: 'button', class: 'btn', onclick: () => layer.close() }, 'Close');
  const layer = openLayer({
    labelledBy: 'help-title',
    className: 'help',
    content: [
      h('h2', { id: 'help-title' }, 'Keyboard shortcuts'),
      h('p', { class: 'muted' }, `Shortcuts are ignored while typing in a field. ${modLabel} is the primary modifier.`),
      h('dl', { class: 'shortcuts' }, rows),
      h('div', { class: 'dialog-actions' }, close),
    ],
    initialFocus: close,
  });
}

const option = (o, value) => h('option', { value: String(o.id), selected: o.id === value }, o.label);
const field = (labelText, forId, control, ...extra) =>
  h('div', { class: 'field' }, h('label', { for: forId }, labelText), control, ...extra);

/** Create (issue = null) or edit an issue. `onSubmit(fields)` runs only with a valid title. */
export function openIssueDialog({ issue = null, onSubmit }) {
  const start = {
    title: issue?.title ?? '',
    description: issue?.description ?? '',
    status: issue?.status ?? 'todo',
    priority: issue?.priority ?? 0,
    labels: issue?.labels ?? [],
  };
  let labels = [...start.labels];
  const id = nextId('issue');

  const titleInput = h('input', {
    id: `${id}-title`, type: 'text', maxlength: String(MAX_TITLE), autocomplete: 'off', value: start.title,
    'aria-required': 'true', 'aria-describedby': `${id}-error ${id}-count`,
    oninput: () => {
      updateCount();
      hideError();
    },
  });
  const count = h('span', { id: `${id}-count`, class: 'counter' });
  const error = h('p', { id: `${id}-error`, class: 'field-error', role: 'alert', hidden: true }, 'Title is required');
  const description = h('textarea', { id: `${id}-description`, rows: '4' }, start.description);
  const status = h('select', { id: `${id}-status` }, STATUSES.map((s) => option(s, start.status)));
  const priority = h('select', { id: `${id}-priority` }, PRIORITIES.map((p) => option(p, start.priority)));
  const chips = h('ul', { class: 'chips' });
  const labelInput = h('input', {
    id: `${id}-labels`, type: 'text', autocomplete: 'off', placeholder: 'bug, ui', 'aria-describedby': `${id}-labels-hint`,
    oninput: () => labelInput.value.includes(',') && commitLabels(),
    onkeydown: (e) => {
      if (e.key !== 'Enter' || isMod(e)) return;
      e.preventDefault();
      commitLabels();
    },
    onblur: () => commitLabels(),
  });

  function updateCount() {
    count.textContent = `${titleInput.value.length}/${MAX_TITLE}`;
  }
  function hideError() {
    error.hidden = true;
    titleInput.removeAttribute('aria-invalid');
  }
  function renderChips() {
    chips.replaceChildren(
      ...labels.map((label) =>
        h('li', { class: 'chip' }, label,
          h('button', {
            type: 'button', class: 'chip-remove', 'aria-label': `Remove label ${label}`,
            onclick: () => {
              labels = labels.filter((l) => l !== label);
              renderChips();
              labelInput.focus();
            },
          }, '×')),
      ),
    );
  }
  /** Moves comma-separated text from the input into chips. */
  function commitLabels() {
    labels = cleanLabels([...labels, ...labelInput.value.split(',')]);
    labelInput.value = '';
    renderChips();
  }
  const isDirty = () =>
    titleInput.value !== start.title ||
    description.value !== start.description ||
    status.value !== start.status ||
    Number(priority.value) !== start.priority ||
    labels.join('\n') !== start.labels.join('\n') ||
    labelInput.value.trim() !== '';

  async function requestClose() {
    const discard = !isDirty() || (await confirmDialog({
      title: 'Discard changes?',
      message: 'Your edits to this issue have not been saved.',
      confirmLabel: 'Discard',
      cancelLabel: 'Keep editing',
      danger: true,
    }));
    if (discard) layer.close();
  }
  function submit() {
    commitLabels();
    const title = titleInput.value.trim();
    if (!title) {
      error.hidden = false;
      titleInput.setAttribute('aria-invalid', 'true');
      titleInput.focus();
      return;
    }
    onSubmit({ title, description: description.value, status: status.value, priority: Number(priority.value), labels });
    layer.close();
  }

  const form = h(
    'form',
    {
      novalidate: true,
      onsubmit: (e) => {
        e.preventDefault();
        submit();
      },
      onkeydown: (e) => {
        if (e.key === 'Enter' && isMod(e)) {
          e.preventDefault();
          submit();
        }
      },
    },
    h('h2', { id: `${id}-heading` }, issue ? `Edit ${issue.key}` : 'New issue'),
    h('div', { class: 'field' },
      h('div', { class: 'field-row' }, h('label', { for: `${id}-title` }, 'Title'), count),
      titleInput, error),
    field('Description', `${id}-description`, description),
    h('div', { class: 'field-pair' },
      field('Status', `${id}-status`, status),
      field('Priority', `${id}-priority`, priority)),
    field('Labels', `${id}-labels`, labelInput, h('p', { id: `${id}-labels-hint`, class: 'hint' }, 'Separate with commas'), chips),
    h('div', { class: 'dialog-actions' },
      h('span', { class: 'hint' }, `${modLabel}+Enter to save`),
      h('button', { type: 'button', class: 'btn', onclick: () => requestClose() }, 'Cancel'),
      h('button', { type: 'submit', class: 'btn btn-primary' }, 'Save')),
  );

  updateCount();
  renderChips();
  const layer = openLayer({
    labelledBy: `${id}-heading`,
    className: 'modal',
    content: form,
    onEscape: requestClose,
    initialFocus: titleInput,
  });
}
