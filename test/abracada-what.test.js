// 아브라카왓: 돌 구성, 준비(인원별 공개 돌·비밀 돌), 주문 8개 효과, 실패, 이어 외치기 규칙, 채우기, 라운드 점수, 게임 끝, 자동 대전, 서버 통합
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const g = require('../games/abracada-what');
const T = g._test;

// 돌 36개: n번이 n개
const st = T.newStones();
assert.equal(st.length, 36);
for (let n = 1; n <= 8; n++) assert.equal(st.filter(x => x === n).length, n);

function room(n) { const r = { p: Array.from({ length: n }, (_, i) => ({ name: 'P' + i })), phase: 'lobby' }; g.start(r); return r; }
const total = r => r.p.reduce((s, p) => s + p.stones.length + p.secrets.length, 0) + r.pile.length + r.secret.length + Object.values(r.board).reduce((a, b) => a + b, 0);

// 준비: 인원별 공개 돌, 비밀 돌 4개, 각자 5개, 생명 6
for (const [n, rm] of [[2, 12], [3, 6], [4, 0], [5, 0]]) {
  const r = room(n);
  assert.equal(Object.values(r.board).reduce((a, b) => a + b, 0), rm, `${n}명 공개 돌 ${rm}`);
  assert.equal(r.secret.length, 4);
  assert.ok(r.p.every(p => p.stones.length === 5 && p.life === 6));
  assert.equal(total(r), 36);
}

// 내 돌은 안 보이고 남의 돌은 보임
let r = room(3);
let v = g.view(r, r.p[0]);
assert.equal(v.players[0].stones, null); assert.equal(v.myStones, null); assert.equal(v.myCount, 5);
assert.deepEqual(v.players[1].stones, r.p[1].stones);

// 주문 효과 직접 확인
function setup(n, stones, life) {
  const r = room(n); r.turn = 0; r.chain = 0;
  r.p.forEach((p, i) => { p.stones = stones[i] ? [...stones[i]] : [8, 8, 8, 8, 8]; p.life = life?.[i] ?? 6; p.secrets = []; });
  for (let n = 1; n <= 8; n++) r.board[n] = 0;
  return r;
}
const cast = (r, i, n) => g.act(r, r.p[i], { action: 'aw-cast', n });
const end = (r, i) => g.act(r, r.p[i], { action: 'aw-end' });

// 2번: 다른 사람 −1, 나 +1 (최대 6)
r = setup(3, [[2, 3, 3, 4, 5]], [4, 6, 6]); cast(r, 0, 2);
assert.deepEqual(r.p.map(p => p.life), [5, 5, 5]); assert.equal(r.board[2], 1); assert.equal(r.chain, 2);
// 낮은 번호는 못 외침, 같은 번호는 됨
assert.throws(() => cast(r, 0, 1), /2번 이상/);
// 3번: 주사위만큼 회복(최대 6)
cast(r, 0, 3); assert.equal(r.p[0].life, 6); assert.ok(r.last.roll >= 1 && r.last.roll <= 6);
// 4번: 비밀 돌 하나 가져옴, 본인만 보임
cast(r, 0, 4); assert.equal(r.p[0].secrets.length, 1); assert.equal(r.secret.length, 3);
assert.deepEqual(g.view(r, r.p[0]).mySecrets, r.p[0].secrets); assert.deepEqual(g.view(r, r.p[1]).mySecrets, []);
assert.equal(g.view(r, r.p[1]).players[0].secretCount, 1);
// 5번: 양옆 −1
cast(r, 0, 5); assert.deepEqual(r.p.map(p => p.life), [6, 4, 4]);
// 끝내면 5개까지 채우고 왼쪽(다음) 사람 차례
const pileBefore = r.pile.length; end(r, 0);
assert.equal(r.p[0].stones.length, 5); assert.equal(r.pile.length, pileBefore - 4); assert.equal(r.turn, 1);
assert.throws(() => end(r, 1), /한 번은/);

// 6번 왼쪽(다음), 7번 오른쪽(이전)
r = setup(4, [[6, 7, 1, 1, 1]]); cast(r, 0, 6); cast(r, 0, 7);
assert.deepEqual(r.p.map(p => p.life), [6, 5, 6, 5]);
// 8번 +1
r = setup(3, [[8, 1, 1, 1, 1]], [3, 6, 6]); cast(r, 0, 8); assert.equal(r.p[0].life, 4);
// 8번 다음엔 8번만
assert.throws(() => cast(r, 0, 7), /8번 이상/);
// 5번 2명: 상대만 −1
r = setup(2, [[5, 1, 1, 1, 1]]); cast(r, 0, 5); assert.deepEqual(r.p.map(p => p.life), [6, 5]);
// 1번: 주사위만큼 모두 −
r = setup(3, [[1, 8, 8, 8, 8]]); cast(r, 0, 1);
const roll = r.last.roll; assert.ok(roll >= 1 && roll <= 6);
if (roll < 6) assert.deepEqual(r.p.map(p => p.life), [6, 6 - roll, 6 - roll]);

// 생명이 바닥·가득이라 덜 깎이거나 덜 찰 때 이유 표시
r = setup(3, [[2, 8, 8, 8, 8]], [5, 1, 6]); cast(r, 0, 2);
assert.ok(r.last.fx.includes('P1 −1'), r.last.fx);
r = setup(3, [[1, 8, 8, 8, 8]], [6, 1, 6]); cast(r, 0, 1);
if (r.last.roll > 1) assert.ok(r.last.fx.includes('P1 −1(생명 바닥)'), r.last.fx);
r = setup(3, [[3, 8, 8, 8, 8]], [5, 6, 6]); cast(r, 0, 3);
assert.ok(r.last.fx.includes(r.last.roll > 1 ? 'P0 +1(최대 6)' : 'P0 +1'), r.last.fx);
// 실패: 생명 −1, 차례 끝, 채우기
r = setup(3, [[2, 2, 3, 3, 4]]); cast(r, 0, 7);
assert.equal(r.p[0].life, 5); assert.equal(r.turn, 1); assert.equal(r.last.ok, false);
// 1번 실패: 주사위만큼
r = setup(3, [[2, 2, 3, 3, 4]]); cast(r, 0, 1); assert.equal(r.p[0].life, 6 - r.last.roll);

// 라운드 끝 ① 쓰러뜨림: 3점, 다른 생존자 1점, 쓰러진 사람 0점, 비밀 돌 보너스
r = setup(3, [[6, 1, 1, 1, 1]], [6, 1, 6]); r.p[2].secrets = [3, 5]; r.p[1].secrets = [2];
cast(r, 0, 6);
assert.equal(r.stage, 'done'); assert.deepEqual(r.p.map(p => p.gain), [3, 0, 3], '쓰러뜨린 3, 쓰러진 0(비밀 돌 없음), 생존 1+비밀 2');
// ② 돌을 다 씀: 3점, 나머지 0점(비밀 돌도 없음)
r = setup(3, [[8]]); r.p[1].secrets = [2]; cast(r, 0, 8);
assert.equal(r.stage, 'done'); assert.deepEqual(r.p.map(p => p.gain), [3, 0, 0]); assert.ok(r.p[1].life === 0);
assert.equal(r.endKind, 'empty'); assert.equal(g.view(r, r.p[1]).endKind, 'empty'); assert.equal(r.p[1].detail, '상대가 돌을 다 씀');
// ③ 스스로 쓰러짐: 승자 없이 생존자 1점
r = setup(3, [[2, 2, 2, 2, 2]], [1, 6, 6]); cast(r, 0, 8);
assert.equal(r.stage, 'done'); assert.equal(r.roundWinner, null); assert.deepEqual(r.p.map(p => p.gain), [0, 1, 1]);
// 라운드가 끝나면 내 돌도 보임
assert.deepEqual(g.view(r, r.p[0]).myStones, r.p[0].stones);
// 다음 라운드: 쉬고 나서 새로 나눔, 생명 6
r.pauseUntil = 1; g.tick(r); assert.equal(r.stage, 'cast'); assert.equal(r.round, 2); assert.ok(r.p.every(p => p.life === 6 && p.stones.length === 5));

// 게임 끝: 8점
r = setup(3, [[8]]); r.p[0].score = 6; cast(r, 0, 8);
assert.equal(r.phase, 'finished'); assert.deepEqual(r.winners, ['P0']);

// 자동 대전: 인원별로 끝까지 (시간 초과 처리 포함)
let games = 0;
for (const n of [2, 3, 4, 5]) for (let rep = 0; rep < 40; rep++) {
  r = room(n);
  for (let guard = 0; guard < 20000 && r.phase === 'play'; guard++) {
    if (r.stage === 'done') { r.pauseUntil = 1; g.tick(r); assert.equal(total(r), 36); continue; }
    const i = r.turn;
    // 무작위로 외치거나 끝내기, 가끔은 시간 초과
    if (Math.random() < 0.2) g.auto(r);
    else if (r.chain && Math.random() < 0.4) end(r, i);
    else cast(r, i, r.chain + Math.floor(Math.random() * (9 - Math.max(1, r.chain))) || 1);
    assert.ok(r.p.every(p => p.life >= 0 && p.life <= 6));
    assert.equal(total(r), 36, '돌 개수 유지');
  }
  assert.equal(r.phase, 'finished', `${n}명 게임이 끝남`);
  assert.ok(r.winners.length >= 1 && r.p.some(p => p.score >= 8));
  games++;
}

// 서버 통합
(async () => {
  const PORT = 3183, base = `http://127.0.0.1:${PORT}/api/`;
  const post = async (op, b) => (await fetch(base + op, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) })).json();
  const server = spawn(process.execPath, ['server.js'], { cwd: __dirname + '/..', env: { ...process.env, PORT, SITE_INVITE_KEY: '' } });
  await new Promise(res => setTimeout(res, 500));
  try {
    const list = await (await fetch(base + 'games')).json();
    assert.ok(list.some(x => x.id === 'abracada-what' && x.name === '아브라카왓' && x.maxPlayers === 5));
    const a = await post('create', { name: 'A', game: 'abracada-what' });
    const seats = [a, await post('join', { name: 'B', code: a.code }), await post('join', { name: 'C', code: a.code })].map(s => ({ ...s, code: a.code }));
    for (const x of seats) await post('ready', x);
    await new Promise(res => setTimeout(res, 3400));
    let s = await post('state', seats[0]);
    assert.equal(s.phase, 'play'); assert.equal(s.players[0].stones, null); assert.equal(s.players[1].stones.length, 5);
    for (let k = 0; k < 3000; k++) {
      s = await post('state', seats[0]);
      if (s.phase !== 'play') break;
      if (s.stage !== 'cast') { await new Promise(res => setTimeout(res, 300)); continue; }
      const me = seats[s.turn]; const st = await post('state', me);
      const body = st.chain && Math.random() < 0.5 ? { action: 'aw-end' } : { action: 'aw-cast', n: Math.max(st.chain, 1 + Math.floor(Math.random() * 8)) };
      const x = await post('act', { ...me, ...body, turnId: st.turnId });
      assert.ok(!x.error, x.error);
    }
    assert.equal(s.phase, 'finished', '서버로 끝까지');
    console.log(`아브라카왓 돌 구성·준비·주문 8개·실패·이어 외치기·채우기·라운드 점수 3종·게임 끝·자동 대전 ${games}판·서버 통합 통과`);
  } finally { server.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
