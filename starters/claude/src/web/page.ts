import { el, render } from './element.ts';

const name = '__SKIN_NAME__';

function toolbar() {
  return el('div', { class: 'toolbar', id: 'toolbar', hidden: true },
    el('div', { class: 'period' },
      el('button', { id: 'previous', type: 'button', 'aria-label': 'Previous month' }, '‹'),
      el('input', {
        id: 'period', type: 'month', 'aria-label': 'Journal month',
        min: '1000-01', max: '9999-12', required: true,
      }),
      el('button', { id: 'next', type: 'button', 'aria-label': 'Next month' }, '›'),
    ),
    el('button', { type: 'button', class: 'primary', id: 'new', disabled: true }, 'Add entry'),
  );
}

function journal() {
  return el('main', { class: 'frame journal' },
    el('div', { class: 'lead' },
      el('h1', {}, 'My journal'),
      el('p', { class: 'lede' },
        'Save a book and a thought in Claude. Come here to revisit your notes or make a correction.'),
      toolbar(),
    ),
    el('div', { class: 'log' },
      el('p', { class: 'status', id: 'status', role: 'status' }, 'Opening your journal…'),
      el('section', { id: 'empty', class: 'empty', hidden: true },
        el('h2', {}, 'No entries this month'),
        el('p', { id: 'empty-action' }, 'Add a book here or ask Claude to save a reading note.'),
      ),
      el('ul', { id: 'entries', class: 'entries', 'aria-label': 'Reading entries' }),
    ),
  );
}

function editor() {
  return el('dialog', { id: 'editor', 'aria-labelledby': 'editor-title' },
    el('form', { id: 'entry-form' },
      el('h2', { id: 'editor-title' }, 'New entry'),
      el('div', { id: 'conflicts' }),
      el('label', { for: 'book' }, 'Book title'),
      el('input', { id: 'book', maxlength: 200, required: true, autofocus: true }),
      el('label', { for: 'day' }, 'Date'),
      el('input', { id: 'day', type: 'date', min: '1000-01-01', max: '9999-12-31', required: true }),
      el('label', { for: 'note' }, 'Reading note ', el('span', {}, '(optional)')),
      el('textarea', { id: 'note', rows: 4, maxlength: 2000 }),
      el('p', { id: 'save-status', class: 'message', role: 'status' }),
      el('div', { class: 'actions' },
        el('button', { type: 'button', id: 'cancel' }, 'Cancel'),
        el('button', { type: 'submit', class: 'primary', id: 'save' }, 'Save entry'),
      ),
    ),
  );
}

export function metadata(): string {
  return render(
    el('title', {}, name),
    el('meta', { name: 'claude:viewport-fit-sides', content: 'cover' }),
  );
}

export function page(): string {
  return render(
    el('header', { class: 'masthead' },
      el('div', { class: 'frame header-row' }, el('span', { class: 'brand' }, name)),
    ),
    journal(),
    editor(),
  );
}
