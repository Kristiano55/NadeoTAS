// Inputs panel: opens a stored inputs file under the run it belongs to, with Copy and Save.
import { esc } from './format.js';

const cache = new Map();

async function text(path) {
  if (!cache.has(path)) {
    const p = fetch(path).then((r) => (r.ok ? r.text() : Promise.reject(new Error(`HTTP ${r.status}`))));
    p.catch(() => cache.delete(path)); // a failed load can be retried with the next click
    cache.set(path, p);
  }
  return cache.get(path);
}

/** Where the panel goes: a full-width row under a table row, or right after the TAS/RTA block. */
function slot(btn) {
  const tr = btn.closest('tr');
  if (tr) {
    let row = tr.nextElementSibling;
    if (!row?.classList.contains('inputs-row')) {
      row = document.createElement('tr');
      row.className = 'inputs-row';
      row.innerHTML = `<td colspan="${tr.children.length}"></td>`;
      tr.after(row);
    }
    return row.firstElementChild;
  }
  const anchor = btn.closest('.ledger') || btn.parentElement;
  let box = anchor.nextElementSibling;
  if (!box?.classList.contains('inputs-slot')) {
    box = document.createElement('div');
    box.className = 'inputs-slot';
    anchor.after(box);
  }
  return box;
}

async function open(btn) {
  const target = slot(btn);
  const path = btn.dataset.inputs;
  if (btn.getAttribute('aria-expanded') === 'true') { // second click closes
    target.closest('.inputs-row')?.remove();
    target.innerHTML = '';
    btn.setAttribute('aria-expanded', 'false');
    return;
  }
  // the TAS and RTA blocks share one panel slot
  if (!btn.closest('tr')) document.querySelectorAll('.ledger [data-inputs]').forEach((b) => b !== btn && b.setAttribute('aria-expanded', 'false'));
  btn.setAttribute('aria-expanded', 'true');
  target.innerHTML = '<p class="inputs-msg">Loading inputs…</p>';
  try {
    const t = await text(path);
    const lines = t.split('\n').filter((l) => l.trim()).length;
    const name = `${(btn.dataset.label || 'inputs').replace(/[^\w.-]+/g, '_')}.txt`;
    target.innerHTML = `<div class="inputs-panel">
      <div class="inputs-bar"><span>Inputs${btn.dataset.label ? ' · ' + esc(btn.dataset.label) : ''} · ${lines} lines</span>
        <span><button type="button" class="button small primary" data-copy>Copy inputs</button>
        <a class="button small" href="${esc(path)}" download="${esc(name)}">Save .txt</a></span></div>
      <pre tabindex="0">${esc(t)}</pre></div>`;
    target.querySelector('[data-copy]').addEventListener('click', (e) => copy(e.currentTarget, t, target.querySelector('pre')));
  } catch (err) {
    target.innerHTML = `<p class="inputs-msg">These inputs could not be loaded (${esc(err.message)}).</p>`;
  }
}

async function copy(btn, t, pre) {
  try {
    await navigator.clipboard.writeText(t);
  } catch { // clipboard API blocked (e.g. no HTTPS): select the text so Ctrl+C works
    getSelection().selectAllChildren(pre);
    btn.textContent = 'Press Ctrl+C';
    return;
  }
  btn.textContent = 'Copied';
  setTimeout(() => { btn.textContent = 'Copy inputs'; }, 1600);
}

/** One listener for the whole page: works on every view without re-wiring. */
export function wire(root) {
  root.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-inputs]');
    if (btn) open(btn);
  });
}
