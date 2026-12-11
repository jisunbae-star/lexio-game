// 우노: 구성, 내기, 와일드·+4 조건, 쌓기(같은 종류만), 건너뛰기·방향, 1장 가져와서 내기/넘기기, 우노 외치기, 우승, 자동 대전, 서버 통합
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const g = require('../games/uno');

const d = g._test.newDeck();
assert.equal(d.length, 108);
assert.equal(d.filter(c => c.v === 'w').length, 4); assert.equal(d.filter(c => c.v === 'w4').length, 4);
assert.equal(d.filter(c => c.c === 'R').length, 25);

let id = 0;
const K = (c, v) => ({ c, v, k: (c || 'X') + v + '_t' + (id++) });
function room(n, hands, top = K('R', '5')) {
  const r = { p: Array.from({ length: n }, (_, i) => ({ name: 'P' + i })), phase: 'lobby' }; g.start(r);
  r.turn = 0; r.top = top; r.color = top.c; r.discard = [top]; r.dir = 1; r.stack = 0; r.stackType = null; r.drawn = null;
  hands.forEach((h, i) => { r.p[i].hand = h; });
  return r;
}
const play = (r, i, c, color) => g.act(r, r.p[i], { action: 'uno-play', key: c.k, color });
const draw = (r, i) => g.act(r, r.p[i], { action: 'uno-draw' });

// 시작
for (let k = 0; k < 20; k++) { const r = { p: [{ name: 'A' }, { name: 'B' }], phase: 'lobby' }; g.start(r); assert.ok(/^\d$/.test(r.top.v)); assert.ok(r.p.every(p => p.hand.length === 7)); }

// 색·숫자·기호, 와일드 언제든, +4는 현재 색 없을 때만
let a = K('R', '9'), b = K('B', '5'), c = K('B', '7'), w = K(null, 'w'), w4 = K(null, 'w4');
let r = room(3, [[a, b, c, w, w4], [K('G', '1')], [K('Y', '2')]]);
assert.deepEqual(g.view(r, r.p[0]).legalKeys.sort(), [a.k, b.k, w.k].sort(), '빨강 있으니 +4 안 됨');
assert.throws(() => play(r, 0, w4, 'G'), /없을 때만/);
assert.throws(() => play(r, 0, w), /색을/);
play(r, 0, w, 'G'); assert.equal(r.color, 'G'); assert.equal(r.turn, 1);

// +2 쌓기 → +4로는 못 받음 → 다 가져감
const d1 = K('R', 'd2'), d2 = K('B', 'd2'), x4 = K(null, 'w4');
r = room(3, [[d1, K('R', '1')], [d2, x4, K('G', '3')], [K('Y', '8'), K('Y', '9')]]);
play(r, 0, d1); assert.equal(r.stack, 2);
assert.deepEqual(g.view(r, r.p[1]).legalKeys, [d2.k], '+2 위엔 +2만');
play(r, 1, d2); assert.equal(r.stack, 4);
draw(r, 2); assert.equal(r.p[2].hand.length, 6); assert.equal(r.stack, 0); assert.equal(r.turn, 0);
// +4 쌓기
const y4 = K(null, 'w4'), z4 = K(null, 'w4');
r = room(3, [[y4, K('G', '1')], [z4, K('R', 'd2'), K('R', '3')], [K('Y', '8')]], K('B', '5'));
play(r, 0, y4, 'R'); assert.equal(r.stack, 4);
assert.deepEqual(g.view(r, r.p[1]).legalKeys, [z4.k], '+4 위엔 +4만 (빨강이 있어도)');
play(r, 1, z4, 'Y'); assert.equal(r.stack, 8);
draw(r, 2); assert.equal(r.p[2].hand.length, 9);

// 건너뛰기, 방향 바꾸기, 2명일 때 방향 바꾸기 = 한 번 더
r = room(3, [[K('R', 'skip'), K('R', '1')], [K('G', '1')], [K('Y', '1')]]);
play(r, 0, r.p[0].hand[0]); assert.equal(r.turn, 2);
r = room(3, [[K('R', 'rev'), K('R', '1')], [K('G', '1')], [K('Y', '1')]]);
play(r, 0, r.p[0].hand[0]); assert.equal(r.turn, 2); assert.equal(r.dir, -1);
r = room(2, [[K('R', 'rev'), K('R', '1')], [K('G', '1')]]);
play(r, 0, r.p[0].hand[0]); assert.equal(r.turn, 0);

// 1장 가져오기: 낼 수 있으면 그 카드만 내거나 넘기기
r = room(2, [[K('G', '1'), K('G', '2')], [K('Y', '1')]]);
r.pile.push(K('R', '7'));
draw(r, 0); assert.ok(r.drawn); assert.equal(r.turn, 0);
assert.deepEqual(g.view(r, r.p[0]).legalKeys, [r.drawn]);
assert.throws(() => play(r, 0, r.p[0].hand.find(c => c.v === '1')), /방금/);
g.act(r, r.p[0], { action: 'uno-pass' }); assert.equal(r.turn, 1); assert.equal(r.drawn, null);
// 낼 수 없는 카드를 가져오면 바로 끝
r = room(2, [[K('G', '1')], [K('Y', '1')]]);
r.pile.push(K('B', '8'));
draw(r, 0); assert.equal(r.turn, 1);

// 우노: 남이 먼저 누르면 2장
r = room(3, [[K('R', '9'), K('G', '3')], [K('G', '1')], [K('Y', '1')]]);
play(r, 0, r.p[0].hand[0]); assert.deepEqual(r.uno, { i: 0, called: false });
g.act(r, r.p[1], { action: 'uno-call' }); assert.equal(r.p[0].hand.length, 3);
r = room(3, [[K('R', '9'), K('G', '3')], [K('G', '1')], [K('Y', '1')]]);
play(r, 0, r.p[0].hand[0]); g.act(r, r.p[0], { action: 'uno-call' }); assert.equal(r.p[0].hand.length, 1);
// 우승
r = room(2, [[K('R', '9')], [K('G', '1')]]);
play(r, 0, r.p[0].hand[0]); assert.equal(r.phase, 'finished'); assert.deepEqual(r.winners, ['P0']);

// 자동 대전
let games = 0;
for (const n of [2, 3, 4, 6, 8, 10]) for (let rep = 0; rep < 50; rep++) {
  r = { p: Array.from({ length: n }, (_, i) => ({ name: 'P' + i })), phase: 'lobby' }; g.start(r);
  for (let k = 0; k < 8000 && r.phase === 'play'; k++) {
    const i = r.turn, v = g.view(r, r.p[i]);
    if (r.uno && Math.random() < 0.3) { try { g.act(r, r.p[Math.floor(Math.random() * n)], { action: 'uno-call' }); } catch {} }
    if (Math.random() < 0.1) g.auto(r);
    else if (v.legalKeys.length && Math.random() < 0.85) g.act(r, r.p[i], { action: 'uno-play', key: v.legalKeys[Math.floor(Math.random() * v.legalKeys.length)], color: ['R', 'Y', 'G', 'B'][Math.floor(Math.random() * 4)] });
    else if (r.drawn) g.act(r, r.p[i], { action: 'uno-pass' });
    else draw(r, i);
    const total = r.p.reduce((s, p) => s + p.hand.length, 0) + r.pile.length + r.discard.length;
    assert.equal(total, 108, '108장 유지');
  }
  if (r.phase === 'finished') games++;
}
assert.ok(games > 280, '대부분 끝까지: ' + games);

(async () => {
  const PORT = 3186, base = `http://127.0.0.1:${PORT}/api/`;
  const post = async (op, b) => (await fetch(base + op, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) })).json();
  const server = spawn(process.execPath, ['server.js'], { cwd: __dirname + '/..', env: { ...process.env, PORT, SITE_INVITE_KEY: '' } });
  await new Promise(res => setTimeout(res, 500));
  try {
    const a = await post('create', { name: 'A', game: 'uno' });
    const seats = [a, await post('join', { name: 'B', code: a.code }), await post('join', { name: 'C', code: a.code })].map(s => ({ ...s, code: a.code }));
    for (const x of seats) await post('ready', x);
    await new Promise(res => setTimeout(res, 3400));
    let s;
    for (let k = 0; k < 3000; k++) {
      s = await post('state', seats[0]);
      if (s.phase !== 'play') break;
      const me = seats[s.turn]; const st = await post('state', me);
      const key = st.legalKeys[0];
      const body = key ? { action: 'uno-play', key, color: 'R' } : st.drawn ? { action: 'uno-pass' } : { action: 'uno-draw' };
      const x = await post('act', { ...me, ...body, turnId: st.turnId }); assert.ok(!x.error, x.error);
    }
    assert.equal(s.phase, 'finished');
    console.log(`우노 구성·내기·와일드·+4 조건·쌓기·건너뛰기·방향·가져와서 내기/넘기기·우노 외치기·우승·자동 대전 ${games}판·서버 통합 통과`);
  } finally { server.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
