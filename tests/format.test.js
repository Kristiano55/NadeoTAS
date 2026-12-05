// node --test tests/   (Node 20+, no dependencies)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { esc, fmtTime, fmtTotal, fmtDiff, fmtValue, fmtDate, pct } from '../js/format.js';
import { index, setScope, summarise, filterRecords, search, savedPct, tmtasAhead, perYear } from '../js/data.js';

test('times', () => {
  assert.equal(fmtTime(17390), '17.39');
  assert.equal(fmtTime(82550), '1:22.55');
  assert.equal(fmtTime(5500), '5.50');
  assert.equal(fmtTime(23642), '23.642');
  assert.equal(fmtTime(1109590), '18:29.59');
  assert.equal(fmtTime(7235929), '2:00:35.929');
  assert.equal(fmtTotal(7235929), '2:00:35.93');
  assert.equal(fmtTime(null), '–');
  assert.equal(fmtDiff(-6380), '−6.38');
  assert.equal(fmtDiff(200), '+0.20');
  assert.equal(fmtValue(607, 'score'), '607 pts');
});

test('dates, percentages, escaping', () => {
  assert.equal(fmtDate('2026-11-29'), '29 Nov 2026');
  assert.equal(fmtDate(null), '–');
  assert.equal(pct(0.7816), '78.2%');
  assert.equal(esc('<a href="x">&\'</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');
});

const rec = (id, o = {}) => ({ id, name: id, game: 'g', cat: 'Standard', group: 'Campaign', alt: false, kind: 'time', tas: null, rta: null, saved: null, ...o });
const a = rec('A01', { tas: { v: 17390, by: ['Kimura'], date: '2026-11-29', links: { video: 'v' } }, rta: { v: 23770 }, saved: 6380 });
const b = rec('A02', { rta: { v: 15000 } });
const c = rec('A03 - 1 Lap', { cat: 'One Lap', tas: { v: 9000, by: ['Alex'], date: '2025-01-01', links: {} } });
const site = index({ records: [a, b, c], games: [{ id: 'g' }], players: [{ id: 'kimura', key: 'kimura', name: 'Kimura', aka: [] }], playersAll: [{ id: 'kimura', key: 'kimura', name: 'Kimura', aka: [] }, { id: 'alex', key: 'alex', name: 'Alex', aka: [] }] });

test('default scope counts standard categories only', () => {
  assert.deepEqual(summarise(site.records), { total: 2, done: 1, saved: 6380, tasSum: 17390, rtaSum: 23770 });
  assert.equal(savedPct(a).toFixed(4), (6380 / 23770).toFixed(4));
  assert.deepEqual(perYear(site.records), [['2026', 1]]);
});

test('filters and search', () => {
  assert.deepEqual(filterRecords(site.records, { status: 'open' }).map((r) => r.id), ['A02']);
  assert.deepEqual(filterRecords(site.records, { q: 'kimura' }).map((r) => r.id), ['A01']);
  assert.deepEqual(filterRecords(site.records, { cat: 'One Lap' }).map((r) => r.id), []);
  assert.deepEqual(filterRecords(site.records, { sort: 'recent' }).map((r) => r.id), ['A01', 'A02']);
  assert.deepEqual(search(site, 'a0').maps.length, 2);
  assert.deepEqual(search(site, 'k').maps.length, 0); // needs 2+ letters
  assert.equal(search(site, 'kim').players[0].name, 'Kimura');
});

test('alt categories switch widens every count and the leaderboard', () => {
  assert.deepEqual(filterRecords(site.records, {}).map((r) => r.id), ['A01', 'A02']);
  setScope(site, true);
  assert.equal(summarise(site.records).total, 3);
  assert.deepEqual(filterRecords(site.records, { cat: 'One Lap' }).map((r) => r.id), ['A03 - 1 Lap']);
  assert.equal(search(site, 'a0').maps.length, 3);
  assert.equal(site.playerByKey.get('alex').name, 'Alex');
  setScope(site, false);
  assert.equal(site.playerByKey.get('alex'), undefined);
  assert.equal(summarise(site.records).total, 2);
});

test('TMTAS flag ignores ±10 ms storage rounding', () => {
  assert.equal(tmtasAhead({ ...a, tmtas: { v: 17380 } }), false);
  assert.equal(tmtasAhead({ ...a, tmtas: { v: 17300 } }), true);
  assert.equal(tmtasAhead({ ...a, tmtas: { v: 18000 } }), false);
});

test('built data loads and every record links somewhere real', () => {
  const real = index(JSON.parse(readFileSync(new URL('../data/site.json', import.meta.url))));
  assert.ok(real.records.length > 1000);
  for (const p of real.players) for (const id of p.records) assert.ok(real.recordById.has(id), id);
  for (const r of real.records) assert.ok(real.gameById.has(r.game), r.id);
});
