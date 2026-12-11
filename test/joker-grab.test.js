// 조커잡기: 구성, 짝 버리기, 뽑기, 순서, 빠짐, 패배자, 조커 비밀, 자동 대전, 서버 통합
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const g = require('../games/joker-grab');
const T = g._test;

assert.equal(T.newDeck().length, 53);
const C = (s, r) => ({ s, r, k: s + r }), JK = { s: 'J', r: 0, k: 'JK' };
// 짝 버리기: 같은 숫자 2장씩, 3장이면 1장 남음, 조커는 안 버림
let p = { hand: [C('S', 5), C('H', 5), C('D', 5), C('S', 9), JK], pairs: 0 };
T.discardPairs(p); assert.equal(p.hand.length, 3); assert.equal(p.pairs, 1);

// 시작: 모두 나눔, 짝 없음, 총 장수 홀수(조커 1장 남음)
for (const n of [2, 3, 5, 8]) {
  const r = { p: Array.from({ length: n }, (_, i) => ({ name: 'P' + i })), phase: 'lobby' }; g.start(r);
  for (const q of r.p) { const ranks = q.hand.filter(c => c.s !== 'J').map(c => c.r); assert.equal(new Set(ranks).size, ranks.length, '손에 짝 없음'); }
  const total = r.p.reduce((s, q) => s + q.hand.length, 0) + 2 * r.p.reduce((s, q) => s + q.pairs, 0);
  assert.equal(total, 53);
}

function room(hands) {
  const r = { p: hands.map((_, i) => ({ name: 'P' + i })), phase: 'lobby' }; g.start(r);
  r.phase = 'play'; r.turn = 0; r.safeCount = 0;
  hands.forEach((h, i) => { r.p[i].hand = h.map(c => ({ ...c })); r.p[i].pairs = 0; r.p[i].place = null; });
  return r;
}
const pick = (r, i, pos) => g.act(r, r.p[i], { action: 'jg-pick', pos });

// 뽑아서 짝이 맞으면 버림, 다음 차례는 뺏긴 사람
let r = room([[C('S', 5), C('S', 7)], [C('H', 5)], [C('D', 9), JK]]);
pick(r, 0, 0);
assert.equal(r.p[0].hand.length, 1); assert.equal(r.p[0].pairs, 1); assert.equal(r.last.matched, true);
assert.equal(r.p[1].place, 1, '다 버린 사람은 빠짐'); assert.equal(r.turn, 2, '뺏긴 사람이 빠졌으면 그다음');
// 조커를 뽑았는지는 뽑은 사람만 앎
r = room([[C('S', 5)], [JK, C('H', 9)], [C('D', 9), C('C', 5)]]);
const pos = r.p[1].hand.findIndex(c => c.s === 'J'); pick(r, 0, pos);
assert.equal(g.view(r, r.p[0]).last.joker, true); assert.equal(g.view(r, r.p[2]).last.joker, undefined);
assert.equal(r.turn, 1);
assert.throws(() => pick(r, 1, 9), /골라/);
// 마지막에 조커 든 사람이 패배
r = room([[C('S', 5)], [C('H', 5), JK], []]);
r.p[2].place = 1;
pick(r, 0, r.p[1].hand.findIndex(c => c.r === 5));
assert.equal(r.phase, 'finished'); assert.equal(r.loser, 1); assert.deepEqual(r.winners, ['P0', 'P2']);
assert.ok(g.view(r, r.p[0]).players[1].hand.some(c => c.s === 'J'), '끝나면 손패 공개');

// 자동 대전
let games = 0;
for (const n of [2, 3, 4, 5, 6, 7, 8]) for (let rep = 0; rep < 60; rep++) {
  r = { p: Array.from({ length: n }, (_, i) => ({ name: 'P' + i })), phase: 'lobby' }; g.start(r);
  for (let k = 0; k < 5000 && r.phase === 'play'; k++) {
    if (Math.random() < 0.2) g.auto(r);
    else { const from = g.view(r, r.p[r.turn]).from; pick(r, r.turn, Math.floor(Math.random() * r.p[from].hand.length)); }
    const total = r.p.reduce((s, q) => s + q.hand.length, 0) + 2 * r.p.reduce((s, q) => s + q.pairs, 0);
    assert.equal(total, 53);
  }
  assert.equal(r.phase, 'finished');
  assert.ok(r.p[r.loser].hand.length === 1 && r.p[r.loser].hand[0].s === 'J', '패배자는 조커 1장');
  games++;
}

(async () => {
  const PORT = 3185, base = `http://127.0.0.1:${PORT}/api/`;
  const post = async (op, b) => (await fetch(base + op, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) })).json();
  const server = spawn(process.execPath, ['server.js'], { cwd: __dirname + '/..', env: { ...process.env, PORT, SITE_INVITE_KEY: '' } });
  await new Promise(res => setTimeout(res, 500));
  try {
    const a = await post('create', { name: 'A', game: 'joker-grab' });
    const seats = [a, await post('join', { name: 'B', code: a.code }), await post('join', { name: 'C', code: a.code })].map(s => ({ ...s, code: a.code }));
    for (const x of seats) await post('ready', x);
    await new Promise(res => setTimeout(res, 3400));
    let s;
    for (let k = 0; k < 2000; k++) {
      s = await post('state', seats[0]);
      if (s.phase !== 'play') break;
      const me = seats[s.turn]; const st = await post('state', me);
      const x = await post('act', { ...me, action: 'jg-pick', pos: 0, turnId: st.turnId }); assert.ok(!x.error, x.error);
    }
    assert.equal(s.phase, 'finished'); assert.ok(s.loser != null);
    console.log(`조커잡기 구성·짝 버리기·뽑기·순서·빠짐·패배·조커 비밀·자동 대전 ${games}판·서버 통합 통과`);
  } finally { server.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
