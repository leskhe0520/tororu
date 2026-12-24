// node tests/fairness.mjs  → 완주 여부와 당첨 분포(카이제곱)를 확인합니다.
import { Race, COURSES, parseNames, drawEntries, rng } from '../js/engine.js';
import assert from 'node:assert';
const N = +(process.argv[2] || 1200);
const mk = n => Array.from({ length: n }, (_, i) => ({ id: i, name: 'p' + i }));
for (const c of COURSES) for (const n of [2, 10, 100]) {
  let max = 0, sum = 0, kicks = 0, k = n === 100 ? 3 : 10;
  for (let s = 0; s < k; s++) {
    const r = new Race(mk(n), { course: c.id, seed: s * 7919 + 3 });
    assert(r.runToEnd(), `${c.id} ${n}명 seed ${s}: 끝나지 않음`);
    max = Math.max(max, r.t); sum += r.t; kicks += r.marbles.reduce((a, m) => a + m.kicks, 0);
  }
  console.log(c.id.padEnd(7), String(n).padStart(3) + '명', `평균 ${(sum / k).toFixed(1)}초`, `최대 ${max.toFixed(1)}초`, `끼임보정 ${(kicks / k).toFixed(1)}회`);
}
for (const mode of ['first', 'last']) {
  const cnt = Array(8).fill(0);
  for (let s = 0; s < N; s++) { const r = new Race(mk(8), { course: 'lava', seed: s * 104729 + 11, mode }); assert(r.runToEnd()); assert.equal(r.winners.length, 1); cnt[r.winners[0].id]++; }
  const e = N / 8, chi = cnt.reduce((a, v) => a + (v - e) ** 2 / e, 0);
  console.log(mode, cnt.join(' '), 'chi2', chi.toFixed(2), '(1% 기준 18.48)');
  assert(chi < 18.48);
}
const r = new Race(mk(100), { winners: 5, mode: 'last', seed: 5 }); assert(r.runToEnd(400)); assert.equal(r.winners.length, 5);
const a = new Race(mk(30), { seed: 9, winners: 3 }), b = new Race(mk(30), { seed: 9, winners: 3 });
a.runToEnd(); b.runToEnd(); assert.deepEqual(a.winners.map(w => w.id), b.winners.map(w => w.id));
const p = parseNames('가, 나*3\n\n다 * 2'); assert.deepEqual(p.map(x => [x.name, x.tickets]), [['가', 1], ['나', 3], ['다', 2]]);
const big = drawEntries(Array.from({ length: 21 }, (_, i) => ({ id: i, name: 'x', tickets: i ? 1 : 500 })), 20, rng(1));
assert.equal(big.entries.length, 100); assert(new Set(big.entries.map(e => e.id)).size >= 20);
console.log('모든 검사 통과');
