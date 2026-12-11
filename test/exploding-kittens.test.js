// 폭탄고양이: 구성, 준비, 뽑기, 폭발·해제·다시 넣기, 공격(누적)·건너뛰기·섞기·미래 보기·부탁, 고양이 2·3·5장, 안 돼(뒤집기), 우승, 자동 대전, 서버 통합
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const g = require('../games/exploding-kittens');
const T = g._test;

const all = T.allCards();
assert.equal(all.length, 56); assert.equal(new Set(all.map(c => c.k)).size, 56);
const total = r => r.p.reduce((s, p) => s + p.hand.length, 0) + r.pile.length + r.discard.length + (r.held ? 1 : 0);

// 준비: 해제 1장 + 7장, 폭탄 = 인원−1, 남은 해제는 2~3명이면 2장만
for (const n of [2, 3, 4, 5]) {
  const r = { p: Array.from({ length: n }, (_, i) => ({ name: 'P' + i })), phase: 'lobby' }; g.start(r);
  assert.ok(r.p.every(p => p.hand.length === 8 && p.hand.filter(c => c.t === 'defuse').length >= 1 && !p.hand.some(c => c.t === 'kitten')));
  assert.equal(r.pile.filter(c => c.t === 'kitten').length, n - 1);
  const extraDef = r.pile.filter(c => c.t === 'defuse').length;
  assert.equal(extraDef, n <= 3 ? 2 : 6 - n);
}

let id = 0;
const C = t => ({ t, k: t + '_x' + (id++) });
function room(n, hands, pile) {
  const r = { p: Array.from({ length: n }, (_, i) => ({ name: 'P' + i })), phase: 'lobby' }; g.start(r);
  r.cur = 0; r.turn = 0; r.turnsLeft = 1; r.stage = 'turn'; r.discard = []; r.future = null; r.pending = null;
  hands.forEach((h, i) => { r.p[i].hand = h; });
  if (pile) r.pile = pile; // 배열 끝이 맨 위
  return r;
}
const play = (r, i, cards, extra = {}) => g.act(r, r.p[i], { action: 'ek-play', keys: cards.map(c => c.k), ...extra });
const drawC = (r, i) => g.act(r, r.p[i], { action: 'ek-draw' });
const settle = r => { r.pending.until = 0; g.tick(r); };

// 뽑으면 차례 끝
let a = C('skip');
let r = room(3, [[a], [], []], [C('kitten'), C('taco'), C('melon')]);
drawC(r, 0); assert.equal(r.p[0].hand.length, 2); assert.equal(r.turn, 1);
// 폭탄: 해제 있으면 막고 위치 골라 넣기, 다음 사람 차례
let def = C('defuse');
r = room(3, [[def], [], []], [C('taco'), C('melon'), C('kitten')]);
drawC(r, 0); assert.equal(r.stage, 'defuse'); assert.equal(r.p[0].hand.length, 0);
g.act(r, r.p[0], { action: 'ek-place', pos: 1 });
assert.equal(r.pile[r.pile.length - 2].t, 'kitten', '위에서 2번째'); assert.equal(r.turn, 1);
// 해제 없으면 탈락, 혼자 남으면 우승
r = room(2, [[C('taco')], [C('melon')]], [C('kitten')]);
drawC(r, 0); assert.equal(r.p[0].out, true); assert.equal(r.phase, 'finished'); assert.deepEqual(r.winners, ['P1']);

// 카드는 안 돼 대기(3초) 뒤에 실행
let sk = C('skip');
r = room(3, [[sk], [], []], [C('taco'), C('melon')]);
play(r, 0, [sk]); assert.equal(r.stage, 'nope'); assert.equal(r.turn, 0);
assert.throws(() => drawC(r, 0), /잠시만/);
g.tick(r); assert.equal(r.stage, 'nope', '3초 전엔 그대로');
settle(r); assert.equal(r.turn, 1, '건너뛰기: 안 뽑고 차례 끝'); assert.equal(r.pile.length, 2);
// 안 돼 → 취소, 안 돼 안 돼 → 다시 실행
let at = C('attack'), n1 = C('nope'), n2 = C('nope');
r = room(3, [[at], [n1], [n2]], [C('taco'), C('melon')]);
play(r, 0, [at]); g.act(r, r.p[1], { action: 'ek-nope' });
settle(r); assert.equal(r.turn, 0, '취소돼서 내 차례 그대로'); assert.equal(r.stage, 'turn');
at = C('attack'); n1 = C('nope'); n2 = C('nope');
r = room(3, [[at], [n1], [n2]], [C('taco'), C('melon')]);
play(r, 0, [at]); g.act(r, r.p[1], { action: 'ek-nope' }); g.act(r, r.p[2], { action: 'ek-nope' });
settle(r); assert.equal(r.turn, 1); assert.equal(r.turnsLeft, 2, '공격: 다음 사람 2번');
assert.throws(() => g.act(r, r.p[2], { action: 'ek-nope' }), /지금은/);
// 공격받은 중에 공격하면 남은 차례 + 2
const at2 = C('attack');
r.p[1].hand.push(at2); play(r, 1, [at2]); settle(r);
assert.equal(r.turn, 2); assert.equal(r.turnsLeft, 4);
// 공격받으면 뽑아도 한 번 더
r = room(3, [[], [], []], [C('taco'), C('melon'), C('potato')]); r.turnsLeft = 2;
drawC(r, 0); assert.equal(r.turn, 0); assert.equal(r.turnsLeft, 1); drawC(r, 0); assert.equal(r.turn, 1);
// 미래 보기: 본인만, 위 3장
let fu = C('future'); const top3 = [C('beard'), C('melon'), C('taco')];
r = room(3, [[fu], [], []], [C('rainbow'), ...top3]);
play(r, 0, [fu]); settle(r);
assert.deepEqual(g.view(r, r.p[0]).future, ['taco', 'melon', 'beard']); assert.equal(g.view(r, r.p[1]).future, null);
// 부탁: 상대가 고른 카드를 받음
let fa = C('favor'), gift = C('defuse');
r = room(3, [[fa], [], [gift, C('taco')]], [C('melon')]);
assert.throws(() => play(r, 0, [fa]), /받아올 사람/);
play(r, 0, [fa], { target: 2 }); settle(r);
assert.equal(r.stage, 'favor'); assert.equal(r.turn, 2);
g.act(r, r.p[2], { action: 'ek-give', key: gift.k });
assert.ok(r.p[0].hand.some(c => c.k === gift.k)); assert.equal(r.turn, 0); assert.equal(r.stage, 'turn');
// 고양이 1장은 못 냄, 2장 → 무작위 1장, 3장 → 이름 대서 받기, 5장 → 버린 카드
const t1 = C('taco'), t2 = C('taco'), t3 = C('taco');
r = room(3, [[t1, t2, t3, C('melon')], [C('defuse'), C('skip')], []], [C('beard')]);
assert.throws(() => play(r, 0, [t1]), /2장이나 3장/);
assert.throws(() => play(r, 0, [t1, r.p[0].hand[3]], { target: 1 }), /같은 카드/);
play(r, 0, [t1, t2], { target: 1 }); settle(r);
assert.equal(r.p[0].hand.length, 3); assert.equal(r.p[1].hand.length, 1);
r = room(3, [[C('beard'), C('beard'), C('beard')], [C('defuse'), C('skip')], []], [C('taco')]);
play(r, 0, r.p[0].hand.slice(0, 3), { target: 1, want: 'defuse' }); settle(r);
assert.ok(r.p[0].hand.some(c => c.t === 'defuse')); assert.equal(r.p[1].hand.length, 1);
const five = [C('taco'), C('melon'), C('potato'), C('beard'), C('rainbow')];
r = room(3, [[...five], [], []], [C('taco')]); r.discard = [C('defuse')];
play(r, 0, five); settle(r); assert.equal(r.stage, 'pickDiscard');
const dk = g.view(r, r.p[0]).discardChoices.find(c => c.t === 'defuse').k;
g.act(r, r.p[0], { action: 'ek-pick', key: dk }); assert.deepEqual(r.p[0].hand.map(c => c.t), ['defuse']);
// 해제·폭탄·안 돼는 혼자 못 냄
r = room(3, [[C('defuse'), C('nope')], [], []]);
assert.throws(() => play(r, 0, [r.p[0].hand[0]]), /직접 낼 수 없어요/);
assert.throws(() => play(r, 0, [r.p[0].hand[1]]), /누가 카드를 냈을 때만/);

// 자동 대전: 무작위로 카드 내기·안 돼·뽑기·시간 초과
let games = 0;
for (const n of [2, 3, 4, 5]) for (let rep = 0; rep < 80; rep++) {
  r = { p: Array.from({ length: n }, (_, i) => ({ name: 'P' + i })), phase: 'lobby' }; g.start(r);
  for (let k = 0; k < 6000 && r.phase === 'play'; k++) {
    assert.equal(total(r), 56 - (4 - (n - 1)) - (n <= 3 ? 4 - n : 0), '카드 수 유지');
    if (r.stage === 'nope') {
      const who = r.p.findIndex(p => !p.out && p.hand.some(c => c.t === 'nope'));
      if (who >= 0 && Math.random() < 0.3) g.act(r, r.p[who], { action: 'ek-nope' }); else settle(r);
      continue;
    }
    const i = r.turn, p = r.p[i];
    if (r.stage !== 'turn' || Math.random() < 0.15) { g.auto(r); continue; }
    const acts = p.hand.filter(c => ['attack', 'skip', 'shuffle', 'future', 'favor'].includes(c.t));
    const others = r.p.map((_, k) => k).filter(k => k !== i && !r.p[k].out && r.p[k].hand.length);
    if (acts.length && Math.random() < 0.4) {
      const c = acts[Math.floor(Math.random() * acts.length)];
      if (c.t === 'favor' && !others.length) { drawC(r, i); continue; }
      play(r, i, [c], { target: others[0] });
    } else {
      const byT = {}; for (const c of p.hand) if (T.CATS.includes(c.t)) (byT[c.t] = byT[c.t] || []).push(c);
      const pair = Object.values(byT).find(l => l.length >= 2);
      if (pair && others.length && Math.random() < 0.5) play(r, i, pair.slice(0, 2), { target: others[0] });
      else drawC(r, i);
    }
  }
  assert.equal(r.phase, 'finished'); assert.equal(r.winners.length, 1);
  assert.equal(r.p.filter(p => !p.out).length, 1);
  games++;
}

(async () => {
  const PORT = 3187, base = `http://127.0.0.1:${PORT}/api/`;
  const post = async (op, b) => (await fetch(base + op, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) })).json();
  const server = spawn(process.execPath, ['server.js'], { cwd: __dirname + '/..', env: { ...process.env, PORT, SITE_INVITE_KEY: '' } });
  await new Promise(res => setTimeout(res, 500));
  try {
    const a = await post('create', { name: 'A', game: 'exploding-kittens' });
    const seats = [a, await post('join', { name: 'B', code: a.code }), await post('join', { name: 'C', code: a.code })].map(s => ({ ...s, code: a.code }));
    for (const x of seats) await post('ready', x);
    await new Promise(res => setTimeout(res, 3400));
    let s; let skipped = false;
    for (let k = 0; k < 4000; k++) {
      s = await post('state', seats[0]);
      if (s.phase !== 'play') break;
      if (s.stage === 'nope') { await new Promise(res => setTimeout(res, 400)); continue; }
      const me = seats[s.turn]; const st = await post('state', me);
      let body;
      if (st.stage === 'defuse') body = { action: 'ek-place', pos: 'random' };
      else if (st.stage === 'favor') body = { action: 'ek-give', key: st.hand[0].k };
      else if (st.stage === 'pickDiscard') body = { action: 'ek-pick', key: st.discardChoices[0].k };
      else {
        const sk = st.hand.find(c => c.t === 'skip');
        body = sk && !skipped ? { action: 'ek-play', keys: [sk.k] } : { action: 'ek-draw' };
        if (sk) skipped = true;
      }
      const x = await post('act', { ...me, ...body, turnId: st.turnId }); assert.ok(!x.error, x.error);
    }
    assert.equal(s.phase, 'finished');
    console.log(`폭탄고양이 구성·준비·뽑기·폭발·해제·공격 누적·건너뛰기·미래 보기·부탁·고양이 2·3·5장·안 돼 뒤집기·우승·자동 대전 ${games}판·서버 통합(안 돼 3초 대기 포함) 통과`);
  } finally { server.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
