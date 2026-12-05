// node --test tests/   (Node 20+, no dependencies)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { esc, fmtTime, fmtTotal, fmtDiff, fmtValue, fmtDate, pct } from '../js/format.js';
import { index, setScope, summarise, filterRecords, search, savedPct, tmtasAhead, perYear, beatenRuns, funFacts, markNew, missingFromSheet, mergeDetails } from '../js/data.js';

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
  assert.deepEqual(perYear(site.records), [['2026', 1, 0]]);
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
  for (const p of real.players) assert.ok(p.tases > 0 && p.name, p.id);
  for (const r of real.records) assert.ok(real.gameById.has(r.game), r.id);
});

test('beaten runs: earlier record holders only, current record excluded', () => {
  const h = (cat, v, date) => ({ cat, v, by: ['X'], date, links: {} });
  const r = rec('B01', { game: 'tmnf', tas: { v: 100, by: ['X'], date: '2026-01-01', links: {} }, rta: { v: 200 },
    history: [h('Open', 100, '2026-01-01'), h('WR Route', 110, '2024-01-01'), h('WR Route', 120, '2023-01-01'),
      h('No Uber', 115, '2025-01-01'), h('RTA', 200, '2019-01-01'), h('No Cut', 150, '2022-01-01'), h('No Cut', 140, '2025-06-01')] });
  const s2 = index({ records: [r], games: [{ id: 'tmnf' }], players: [], playersAll: [] });
  assert.deepEqual(beatenRuns(s2).map((b) => b.tas.v), [120, 110]); // 115 never held the record
  assert.equal(beatenRuns(s2)[0].saved, 80);
  setScope(s2, true);
  assert.deepEqual(beatenRuns(s2).map((b) => b.tas.v), [120, 110, 150]); // + the No Cut ladder
  assert.deepEqual(perYear(s2.records, beatenRuns(s2)), [['2022', 0, 1], ['2023', 0, 1], ['2024', 0, 1], ['2026', 1, 0]]);
});

test('fun facts on the real data are consistent', () => {
  const real = index(JSON.parse(readFileSync(new URL('../data/site.json', import.meta.url))));
  setScope(real, false);
  const f = funFacts(real, beatenRuns(real));
  assert.ok(f.shortest.tas.v <= f.longest.tas.v);
  assert.ok(f.oldest.every((r, i) => !i || f.oldest[i - 1].tas.date <= r.tas.date));
  assert.ok(f.closest.every((r) => savedPct(r) > 0));
  assert.ok(f.teamShare > 0 && f.teamShare < 1 && f.day.n >= 1 && f.rewritten.n >= 1);
});

test('new since last visit and missing-from-sheet lists', () => {
  const real = index(JSON.parse(readFileSync(new URL('../data/site.json', import.meta.url))));
  const snap = markNew(real, null);
  assert.equal(real.records.filter((r) => r.isNew).length, 0); // first visit marks nothing
  const r = real.records.find((x) => x.tas);
  snap[r.id] += 10;
  markNew(real, snap);
  assert.deepEqual(real.records.filter((x) => x.isNew).map((x) => x.id), [r.id]);
  assert.ok(missingFromSheet(real).every((x) => x.tmtas.v < (x.tas?.v ?? Infinity)));
});

test('per-game details merge back into the records', () => {
  const real = index(JSON.parse(readFileSync(new URL('../data/site.json', import.meta.url))));
  const a01 = real.recordById.get('tmnf/a01');
  assert.ok(!a01.tas.links.replay && !a01.cats && !a01.tmx);
  mergeDetails(real, JSON.parse(readFileSync(new URL('../data/games/tmnf.json', import.meta.url))));
  assert.ok(a01.tas.links.replay && a01.tas.links.video && a01.cats && a01.tmx && a01.tmtas.url);
  assert.ok(a01.history.every((h) => Object.keys(h.links).length));
});

test('days unbeaten: label and Longest unbeaten sort', async () => {
  const { unbeaten } = await import('../js/ui.js');
  const { daysSince } = await import('../js/format.js');
  assert.equal(daysSince('2026-12-01', Date.parse('2026-12-05')), 4);
  assert.match(unbeaten(new Date().toISOString().slice(0, 10)), /^0 days unbeaten$/);
  const recs = [
    { name: 'a', counted: true, tas: { date: '2020-01-01', by: [] } },
    { name: 'b', counted: true },
    { name: 'c', counted: true, beaten: true, tas: { date: '2010-01-01', by: [] } },
    { name: 'd', counted: true, tas: { date: '2015-06-01', by: [] } },
  ];
  assert.deepEqual(filterRecords(recs, { sort: 'oldest' }).map((r) => r.name), ['d', 'a', 'b', 'c']);
});

test('records table: Date header sorts by days unbeaten, beaten runs carry no age', async () => {
  const { recordsTable } = await import('../js/ui.js');
  const site = { players: [], playersAll: [], envIcons: {} };
  const html = recordsTable(site, [
    { id: 'x', name: 'x', kind: 'time', cat: 'Standard', tas: { v: 1, by: [], date: '2020-01-01' } },
    { id: 'y', name: 'y', kind: 'time', cat: 'Standard', beaten: true, tas: { v: 1, by: [], date: '2019-01-01' } },
  ], { game: true });
  assert.match(html, /data-sort="age"/);
  assert.equal((html.match(/data-age=/g) || []).length, 1);
});
