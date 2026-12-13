// Autocomplete suggestions under a search box: an ARIA 1.2 combobox with a listbox popup.
// highlight() and mix() are pure and unit-tested (tests/suggest.test.js); attachSuggest() needs a DOM.
import { esc, fmtNum } from './format.js';
import { href, recordMeta } from './ui.js';

export const MIN_CHARS = 2;
export const MAX_ITEMS = 8;

/** Escaped text with the first case-insensitive match of query wrapped in <mark>. */
export function highlight(text, query) {
  const s = String(text ?? '');
  const q = String(query ?? '').trim();
  const at = q ? s.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (at < 0) return esc(s);
  return `${esc(s.slice(0, at))}<mark>${esc(s.slice(at, at + q.length))}</mark>${esc(s.slice(at + q.length))}`;
}

/** Up to `max` items: TASers first (at least `players` of them when there are that many, more if maps run short), then maps. */
export function mix(people, maps, max = MAX_ITEMS, players = 3) {
  const nP = Math.min(people.length, Math.max(players, max - maps.length), max);
  return [...people.slice(0, nP), ...maps.slice(0, max - nP)];
}

/** A TASer as a suggestion; names matched only through another spelling show it. */
export function playerItem(p, query = '', tag = 'TASer') {
  const q = query.trim().toLowerCase();
  const aka = q && !p.name.toLowerCase().includes(q) ? p.aka.find((n) => n.toLowerCase().includes(q)) : null;
  return { label: p.name, tag, hint: `${fmtNum(p.tases)} ${p.tases === 1 ? 'TAS' : 'TASes'}${aka ? ` · as “${esc(aka)}”` : ''}`, href: href.player(p) };
}

/** A map as a suggestion: game, environment and category beside it. */
export const mapItem = (site, r) => ({ label: r.name, hint: recordMeta(site, r), href: href.map(r) });

let uid = 0;

/**
 * Turn a text input into a combobox. source(query) returns items { label, hint?, tag? } (hint and tag
 * are trusted HTML, label is plain text); onPick(item) runs when one is chosen.
 * With no option highlighted, Enter does what it did before (the form's own submit).
 */
export function attachSuggest(input, { source, onPick, label = 'Suggestions' }) {
  const id = `sg-${++uid}`;
  const list = document.createElement('ul');
  list.id = id;
  list.className = 'suggest';
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', label);
  list.hidden = true;
  // keep it out of any <label> so its text never becomes part of the input's name
  (input.closest('label') || input).after(list);
  list.parentElement.classList.add('has-suggest');

  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-expanded', 'false');
  input.setAttribute('aria-controls', id);

  let items = [];
  let active = -1;

  const setActive = (i, scroll = true) => {
    active = i;
    [...list.children].forEach((li, n) => li.setAttribute('aria-selected', String(n === i)));
    if (i < 0) { input.removeAttribute('aria-activedescendant'); return; }
    const li = list.children[i];
    input.setAttribute('aria-activedescendant', li.id);
    if (scroll) li.scrollIntoView({ block: 'nearest' });
  };

  const close = () => {
    if (list.hidden) return;
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    setActive(-1);
  };

  const place = () => { // under the input, inside the viewport (phones are narrow)
    const parent = list.offsetParent || document.body;
    const pr = parent.getBoundingClientRect();
    const ir = input.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const width = Math.min(Math.max(ir.width, 300), vw - 16);
    const left = Math.max(8, Math.min(ir.left, vw - 8 - width));
    list.style.width = `${width}px`;
    list.style.left = `${left - pr.left}px`;
    list.style.top = `${ir.bottom - pr.top + 4}px`;
  };

  const open = () => {
    const q = input.value.trim();
    items = q.length >= MIN_CHARS ? source(q).slice(0, MAX_ITEMS) : [];
    if (!items.length) { close(); return; }
    list.innerHTML = items.map((it, i) => `<li id="${id}-${i}" role="option" aria-selected="false">
      <span class="sg-name">${highlight(it.label, q)}</span>${it.tag || it.hint ? `<span class="sg-hint">${it.tag ? `<span class="sg-tag">${it.tag}</span>` : ''}${it.hint || ''}</span>` : ''}</li>`).join('');
    active = -1;
    input.removeAttribute('aria-activedescendant');
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    place();
  };

  const pick = (i) => {
    const it = items[i];
    close();
    if (it) onPick(it);
  };

  input.addEventListener('input', open);
  input.addEventListener('focus', open);
  input.addEventListener('blur', close);
  input.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    const n = items.length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (list.hidden) { open(); if (list.hidden) return; }
      e.preventDefault();
      const down = e.key === 'ArrowDown';
      setActive(active < 0 ? (down ? 0 : n - 1) : (active + (down ? 1 : n - 1)) % n);
    } else if (e.key === 'Enter') {
      if (!list.hidden && active >= 0) { e.preventDefault(); pick(active); } else close();
    } else if (e.key === 'Escape') {
      if (!list.hidden) { e.preventDefault(); close(); }
    }
  });
  // pointerdown/mousedown would move focus off the input (and close the list) before the click lands
  const keep = (e) => e.preventDefault();
  list.addEventListener('pointerdown', keep);
  list.addEventListener('mousedown', keep);
  list.addEventListener('click', (e) => {
    const li = e.target.closest('[role=option]');
    if (li) pick([...list.children].indexOf(li));
  });
  list.addEventListener('pointermove', (e) => {
    const li = e.target.closest('[role=option]');
    if (li) { const i = [...list.children].indexOf(li); if (i !== active) setActive(i, false); }
  });
  return { close };
}
