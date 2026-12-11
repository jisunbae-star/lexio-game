// 원카드: 카드 구성, 내기 규칙, 공격·막기·누적, 7·J·Q·K, 원카드 외치기, 파산, 우승, 자동 대전, 서버 통합
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const g = require('../games/one-card');

const d = g._test.newDeck();
assert.equal(d.length, 54); assert.equal(new Set(d.map(c => c.k)).size, 54);

const C = (s, r) => ({ s, r, k: s + r });
const BJ = { s: 'J', r: 0, k: 'BJ' }, CJ = { s: 'J', r: 0, k: 'CJ' };
function room(n, hands, top = C('H', 5)) {
  const r = { p: Array.from({ length: n }, (_, i) => ({ name: 'P' + i })), phase: 'lobby' };
  g.start(r);
  r.turn = 0; r.top = top; r.suit = top.s; r.discard = [top]; r.dir = 1; r.attack = 0; r.attackStr = 0; r.free = false;
  hands.forEach((h, i) => { r.p[i].hand = h.map(c => ({ ...c })); });
  return r;
}
const play = (r, i, c, suit) => g.act(r, r.p[i], { action: 'oc-play', key: c.k, suit });
const draw = (r, i) => g.act(r, r.p[i], { action: 'oc-draw' });

// 시작: 7장씩, 첫 카드는 일반 숫자
for (let k = 0; k < 30; k++) {
  const r = { p: [{ name: 'A' }, { name: 'B' }, { name: 'C' }], phase: 'lobby' }; g.start(r);
  assert.ok(r.p.every(p => p.hand.length === 7));
  assert.ok(r.top.s !== 'J' && ![1, 2, 7, 11, 12, 13].includes(r.top.r));
  assert.equal(r.pile.length + 1 + 21, 54);
}

// 같은 무늬·숫자만, 조커는 언제든
let r = room(3, [[C('H', 9), C('S', 5), C('S', 9), BJ, C('C', 3)], [C('C', 4), C('C', 6)], [C('D', 8), C('D', 9)]]);
assert.deepEqual(g.view(r, r.p[0]).legalKeys.sort(), ['BJ', 'H9', 'S5'].sort());
assert.throws(() => play(r, 0, C('S', 9)), /같은 무늬/);
play(r, 0, C('H', 9)); assert.equal(r.turn, 1);
// 못 내면 1장 가져오고 끝
draw(r, 1); assert.equal(r.p[1].hand.length, 3); assert.equal(r.turn, 2);

// 공격 2 → 막기(같은 무늬 A) → 누적 → 못 막으면 다 먹음
r = room(3, [[C('H', 2), C('C', 3), C('C', 4)], [C('H', 1), C('S', 2), C('C', 5)], [C('D', 9), C('C', 9)]]);
play(r, 0, C('H', 2)); assert.equal(r.attack, 2);
assert.deepEqual(g.view(r, r.p[1]).legalKeys.sort(), ['H1', 'S2'].sort(), '2 위엔 같은 무늬 A나 다른 2');
play(r, 1, C('H', 1)); assert.equal(r.attack, 5); assert.equal(r.attackStr, 2);
assert.deepEqual(g.view(r, r.p[2]).legalKeys, [], 'A 위엔 2로 못 막음');
draw(r, 2); assert.equal(r.p[2].hand.length, 7); assert.equal(r.attack, 0); assert.equal(r.turn, 0);
// 공격 뒤엔 맨 위 카드(하트 A)와 무늬·숫자 맞추기
assert.ok(g._test.canPlay(r, C('H', 8)) && g._test.canPlay(r, C('S', 1)) && !g._test.canPlay(r, C('S', 8)));

// A 위에 2는 못 냄, 조커는 됨, 흑백 위 컬러, 컬러 위엔 없음
r = room(3, [[C('H', 1), C('C', 3)], [C('H', 2), BJ, C('C', 5)], [CJ, C('D', 9)]]);
play(r, 0, C('H', 1));
assert.deepEqual(g.view(r, r.p[1]).legalKeys, ['BJ']);
play(r, 1, BJ); assert.equal(r.attack, 8);
play(r, 2, CJ); assert.equal(r.attack, 15);
assert.deepEqual(g.view(r, r.p[0]).legalKeys, []);
draw(r, 0); assert.equal(r.free, true, '조커 공격을 받은 뒤엔 아무 카드나');
assert.ok(g._test.canPlay(r, C('S', 13)));

// 7 무늬 바꾸기
r = room(3, [[C('H', 7), C('C', 3)], [C('S', 4), C('H', 4)], [C('D', 9)]]);
assert.throws(() => play(r, 0, C('H', 7)), /무늬/);
play(r, 0, C('H', 7), 'S'); assert.equal(r.suit, 'S');
assert.deepEqual(g.view(r, r.p[1]).legalKeys, ['S4']);
// J 건너뛰기
r = room(3, [[C('H', 11), C('C', 3)], [C('S', 4)], [C('D', 9)]]);
play(r, 0, C('H', 11)); assert.equal(r.turn, 2);
// Q 방향 바꾸기
r = room(3, [[C('H', 12), C('C', 3)], [C('S', 4)], [C('D', 9)]]);
play(r, 0, C('H', 12)); assert.equal(r.turn, 2); assert.equal(r.dir, -1);
// Q 2명이면 한 번 더
r = room(2, [[C('H', 12), C('H', 3)], [C('S', 4)]]);
play(r, 0, C('H', 12)); assert.equal(r.turn, 0);
// K 한 번 더 → 못 내면 1장
r = room(3, [[C('H', 13), C('C', 3), C('C', 4)], [C('S', 4)], [C('D', 9)]]);
play(r, 0, C('H', 13)); assert.equal(r.turn, 0); assert.equal(r.kMode, true);
draw(r, 0); assert.equal(r.turn, 1); assert.equal(r.kMode, false);

// 원카드: 본인이 먼저 누르면 안전, 남이 먼저 누르면 1장
r = room(3, [[C('H', 9), C('C', 3)], [C('S', 4), C('S', 5)], [C('D', 9)]]);
play(r, 0, C('H', 9)); assert.deepEqual(r.oneCard, { i: 0, called: false });
g.act(r, r.p[2], { action: 'oc-call' }); assert.equal(r.p[0].hand.length, 2); assert.equal(r.oneCard, null);
r = room(3, [[C('H', 9), C('C', 3)], [C('S', 4), C('S', 5)], [C('D', 9)]]);
play(r, 0, C('H', 9)); g.act(r, r.p[0], { action: 'oc-call' });
assert.throws(() => g.act(r, r.p[1], { action: 'oc-call' }));
assert.equal(r.p[0].hand.length, 1);

// 다 내면 우승
r = room(3, [[C('H', 9)], [C('S', 4)], [C('D', 9)]]);
play(r, 0, C('H', 9)); assert.equal(r.phase, 'finished'); assert.deepEqual(r.winners, ['P0']);
// 파산: 20장 넘으면 탈락, 혼자 남으면 우승
r = room(2, [[C('H', 2), C('C', 3)], Array.from({ length: 19 }, (_, k) => C('C', (k % 9) + 3))]);
play(r, 0, C('H', 2)); draw(r, 1);
assert.equal(r.p[1].out, true); assert.equal(r.phase, 'finished'); assert.deepEqual(r.winners, ['P0']);

// 자동 대전: 무작위로 내기/가져오기/외치기, 시간 초과 포함 — 카드 수 유지, 언젠가 끝남
let games = 0;
for (const n of [2, 3, 4, 5, 6]) for (let rep = 0; rep < 60; rep++) {
  r = { p: Array.from({ length: n }, (_, i) => ({ name: 'P' + i })), phase: 'lobby' }; g.start(r);
  for (let k = 0; k < 6000 && r.phase === 'play'; k++) {
    const i = r.turn, v = g.view(r, r.p[i]);
    if (r.oneCard && Math.random() < 0.3) { const who = Math.floor(Math.random() * n); try { g.act(r, r.p[who], { action: 'oc-call' }); } catch {} }
    if (r.phase !== 'play') break;
    if (Math.random() < 0.1) g.auto(r);
    else if (v.legalKeys.length && Math.random() < 0.85) {
      const key = v.legalKeys[Math.floor(Math.random() * v.legalKeys.length)];
      play(r, i, { k: key }, ['S', 'H', 'D', 'C'][Math.floor(Math.random() * 4)]);
    } else draw(r, i);
    const total = r.p.reduce((s, p) => s + p.hand.length, 0) + r.pile.length + r.discard.length;
    assert.equal(total, 54, '카드 54장 유지');
    assert.ok(r.p.every(p => p.out || p.hand.length <= 20 || r.phase !== 'play'));
  }
  if (r.phase === 'finished') { assert.equal(r.winners.length, 1); games++; }
}
assert.ok(games > 250, '대부분 끝까지: ' + games);

(async () => {
  const PORT = 3184, base = `http://127.0.0.1:${PORT}/api/`;
  const post = async (op, b) => (await fetch(base + op, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) })).json();
  const server = spawn(process.execPath, ['server.js'], { cwd: __dirname + '/..', env: { ...process.env, PORT, SITE_INVITE_KEY: '' } });
  await new Promise(res => setTimeout(res, 500));
  try {
    const a = await post('create', { name: 'A', game: 'one-card' });
    const seats = [a, await post('join', { name: 'B', code: a.code }), await post('join', { name: 'C', code: a.code })].map(s => ({ ...s, code: a.code }));
    for (const x of seats) await post('ready', x);
    await new Promise(res => setTimeout(res, 3400));
    // 게임 중엔 못 들어옴
    const late = await post('join', { name: 'D', code: a.code });
    assert.match(late.error || '', /게임 중/);
    let s;
    for (let k = 0; k < 3000; k++) {
      s = await post('state', seats[0]);
      if (s.phase !== 'play') break;
      const me = seats[s.turn]; const st = await post('state', me);
      const key = st.legalKeys[0];
      const body = key ? { action: 'oc-play', key, suit: 'S' } : { action: 'oc-draw' };
      const x = await post('act', { ...me, ...body, turnId: st.turnId }); assert.ok(!x.error, x.error);
    }
    assert.equal(s.phase, 'finished');
    // 게임이 끝나면 들어올 수 있음
    const d2 = await post('join', { name: 'D', code: a.code });
    assert.ok(!d2.error, d2.error);
    console.log(`원카드 구성·내기·공격 막기·7·J·Q·K·원카드 외치기·파산·우승·자동 대전 ${games}판·서버 통합(게임 중 입장 막힘, 끝난 뒤 입장) 통과`);
  } finally { server.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
