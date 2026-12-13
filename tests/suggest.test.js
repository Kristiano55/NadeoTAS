// node --test tests/   (Node 20+, no dependencies)
import test from 'node:test';
import assert from 'node:assert/strict';
import { highlight, mix, playerItem } from '../js/suggest.js';

test('highlight marks the first match, case-insensitive, and escapes the rest', () => {
  assert.equal(highlight('StadiumB3', 'umb'), 'Stadi<mark>umB</mark>3');
  assert.equal(highlight('A08', 'a0'), '<mark>A0</mark>8');
  assert.equal(highlight('<b>&x', '&'), '&lt;b&gt;<mark>&amp;</mark>x');
  assert.equal(highlight('a"b', 'zz'), 'a&quot;b');
  assert.equal(highlight('Kimura', '  kim '), '<mark>Kim</mark>ura');
  assert.equal(highlight('Kimura', ''), 'Kimura');
  assert.equal(highlight(null, 'x'), '');
});

test('mix: up to 3 TASers, then maps, 8 at most; more TASers when maps run short', () => {
  const P = (n) => Array.from({ length: n }, (_, i) => `p${i}`);
  const M = (n) => Array.from({ length: n }, (_, i) => `m${i}`);
  assert.deepEqual(mix(P(5), M(10)), ['p0', 'p1', 'p2', 'm0', 'm1', 'm2', 'm3', 'm4']);
  assert.deepEqual(mix(P(1), M(10)), ['p0', 'm0', 'm1', 'm2', 'm3', 'm4', 'm5', 'm6']);
  assert.deepEqual(mix(P(6), M(2)), ['p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'm0', 'm1']);
  assert.deepEqual(mix(P(10), []), P(8));
  assert.deepEqual(mix([], M(3)), M(3));
});

test('playerItem names the other spelling that matched', () => {
  const p = { id: 'kim ura', name: 'Kimura', aka: ['Kim<u>'], tases: 1 };
  assert.deepEqual(playerItem(p, 'kim'), { label: 'Kimura', tag: 'TASer', hint: '1 TAS', href: '#/player/kim%20ura' });
  assert.equal(playerItem({ ...p, tases: 12 }, 'u>', '').hint, '12 TASes · as “Kim&lt;u&gt;”');
});
