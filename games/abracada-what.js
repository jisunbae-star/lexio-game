// 아브라카왓 (Abracada...What?) — 공식 규칙서 기본 규칙 (변형 규칙 없음)
// 돌 36개: 주문 n번이 n개(1~8). 생명 6(최대 6). 각자 돌 5개 — 남의 돌은 보이고 내 돌은 안 보임.
// 2명이면 12개, 3명이면 6개를 빼서 공개. 비밀 돌 4개.
// 차례: 주문을 외침 → 있으면 성공(돌 공개·효과) 후 같거나 큰 번호로 계속하거나 끝냄, 없으면 생명 −1(1번은 주사위만큼) 후 끝.
// 차례가 끝나면 더미에서 5개까지 채움. 다음 사람은 왼쪽(= 다음 차례).
// 라운드 끝: 누가 돌을 다 쓰면 그 사람 3점, 나머지 0점 / 누가 쓰러지면 쓰러뜨린 사람 3점, 남은 생존자 1점
//   (스스로 쓰러지면 승자 없이 생존자 1점) / 생존자는 비밀 돌 1개당 +1. 8점 이상이 나오면 게임 끝.
const { randomInt } = require('node:crypto');

const MAX_LIFE = 6;
const HAND = 5;
const SECRETS = 4;
const GOAL = 8;
const PAUSE_MS = 7000;
const SPELLS = {
  1: '고대 드래곤', 2: '어둠의 방랑자', 3: '달콤한 꿈', 4: '밤의 노래꾼',
  5: '번개 폭풍', 6: '눈보라', 7: '불덩이', 8: '마법 물약',
};

function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const newStones = () => shuffle([1, 2, 3, 4, 5, 6, 7, 8].flatMap(n => Array(n).fill(n)));
const die = () => randomInt(1, 7);
const sortN = a => a.sort((x, y) => x - y);

// 왼쪽 = 다음 차례, 오른쪽 = 이전 차례
const leftOf = (room, i) => (i + 1) % room.p.length;
const rightOf = (room, i) => (i - 1 + room.p.length) % room.p.length;

function deal(room, starter) {
  room.round = (room.round || 0) + 1;
  const n = room.p.length;
  const pile = newStones();
  room.board = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0 };
  for (const p of room.p) { p.stones = sortN(pile.splice(-HAND)); p.life = MAX_LIFE; p.secrets = []; p.gain = 0; p.detail = ''; }
  const remove = n === 2 ? 12 : n === 3 ? 6 : 0;
  for (const s of pile.splice(-remove || pile.length, remove)) room.board[s]++;
  room.removed = { ...room.board };
  room.secret = pile.splice(-SECRETS);
  room.pile = pile;
  room.turn = starter; room.turnId = (room.turnId || 0) + 1;
  room.chain = 0; room.last = null; room.stage = 'cast'; room.pauseUntil = null; room.roundWinner = null; room.endKind = null;
  return [`${room.round}라운드 시작 · ${room.p[starter].name}님부터`];
}

function hurt(room, i, amount, list) {
  const p = room.p[i];
  const before = p.life;
  p.life = Math.max(0, p.life - amount);
  if (before !== p.life) list.push(`${p.name} −${before - p.life}` + (amount > before ? '(생명 바닥)' : ''));
}
function heal(room, i, amount, list) {
  const p = room.p[i];
  const before = p.life;
  p.life = Math.min(MAX_LIFE, p.life + amount);
  if (before === p.life) list.push(`${p.name} 생명 가득`);
  else list.push(`${p.name} +${p.life - before}` + (p.life - before < amount ? `(최대 ${MAX_LIFE})` : ''));
}

// 주문 효과 — 성공했을 때
function effect(room, i, n) {
  const fx = [];
  let roll = null;
  const others = room.p.map((_, k) => k).filter(k => k !== i);
  if (n === 1) { roll = die(); for (const k of others) hurt(room, k, roll, fx); }
  else if (n === 2) { for (const k of others) hurt(room, k, 1, fx); heal(room, i, 1, fx); }
  else if (n === 3) { roll = die(); heal(room, i, roll, fx); }
  else if (n === 4) {
    if (room.secret.length) { room.p[i].secrets.push(room.secret.pop()); fx.push('비밀 돌 1개를 가져갔어요'); }
    else fx.push('남은 비밀 돌이 없어요');
  }
  else if (n === 5) {
    if (room.p.length === 2) hurt(room, others[0], 1, fx);
    else { hurt(room, leftOf(room, i), 1, fx); hurt(room, rightOf(room, i), 1, fx); }
  }
  else if (n === 6) hurt(room, leftOf(room, i), 1, fx);
  else if (n === 7) hurt(room, rightOf(room, i), 1, fx);
  else if (n === 8) heal(room, i, 1, fx);
  return { fx, roll };
}

// 라운드 점수. kind: 'empty'(돌 다 씀) | 'ko'(남을 쓰러뜨림) | 'self'(스스로 쓰러짐)
function endRound(room, winner, kind, notes) {
  room.p.forEach((p, i) => {
    if (kind === 'empty' && i !== winner) p.life = 0;
    let g = 0; const why = [];
    if (i === winner && kind !== 'self') { g += 3; why.push(kind === 'empty' ? '돌을 다 씀 +3' : '쓰러뜨림 +3'); }
    else if (kind !== 'empty' && p.life > 0) { g += 1; why.push('생존 +1'); }
    if (p.life > 0 && p.secrets.length) { g += p.secrets.length; why.push(`비밀 돌 +${p.secrets.length}`); }
    p.gain = g; p.score = (p.score || 0) + g;
    p.detail = why.join(' · ') || (kind === 'empty' ? '상대가 돌을 다 씀' : p.life > 0 ? '' : '쓰러짐');
  });
  room.roundWinner = kind === 'self' ? null : winner;
  room.endKind = kind;
  room.stage = 'done'; room.turn = null; room.turnId++;
  const head = kind === 'empty' ? `${room.p[winner].name}님이 돌을 다 써서 라운드 승리!`
    : kind === 'ko' ? `${room.p[winner].name}님이 쓰러뜨려서 라운드 승리!`
    : `${room.p[winner].name}님이 스스로 쓰러져서 승자 없이 끝났어요`;
  notes.push(`${room.round}라운드 끝 · ${head}`);
  room.nextStarter = leftOf(room, winner);
  if (room.p.some(p => p.score >= GOAL)) {
    // 동점: 마지막 라운드 점수 → 생명 → 공동 우승
    const reach = room.p.filter(p => p.score >= GOAL);
    const key = p => [p.score, p.gain, p.life];
    reach.sort((a, b) => { const x = key(a), y = key(b); return y[0] - x[0] || y[1] - x[1] || y[2] - x[2]; });
    const top = key(reach[0]);
    room.winners = reach.filter(p => { const k = key(p); return k[0] === top[0] && k[1] === top[1] && k[2] === top[2]; }).map(p => p.name);
    room.phase = 'finished';
    notes.push((room.winners.length > 1 ? '공동 우승 · ' : '우승 · ') + room.winners.join(', ') + ` (${top[0]}점)`);
    return notes;
  }
  room.pauseUntil = Date.now() + PAUSE_MS;
  return notes;
}

function finishTurn(room, i, notes) {
  const p = room.p[i];
  while (p.stones.length < HAND && room.pile.length) p.stones.push(room.pile.pop());
  sortN(p.stones);
  room.chain = 0;
  room.turn = leftOf(room, i);
  room.turnId++;
  return notes;
}

function cast(room, i, n) {
  const p = room.p[i];
  const notes = [];
  const has = p.stones.indexOf(n);
  if (has >= 0) {
    p.stones.splice(has, 1);
    room.board[n]++;
    const { fx, roll } = effect(room, i, n);
    room.last = { by: i, n, ok: true, roll, fx, id: (room.last?.id || 0) + 1 };
    notes.push(`${p.name}: ${n}! ${SPELLS[n]} → 성공` + (roll ? ` 🎲${roll}` : '') + (fx.length ? ' · ' + fx.join(', ') : ''));
    const ko = room.p.some(q => q.life <= 0);
    if (ko) return endRound(room, i, 'ko', notes);
    if (!p.stones.length) return endRound(room, i, 'empty', notes);
    room.chain = n;
    room.turnId++;
    return notes;
  }
  const roll = n === 1 ? die() : null;
  const fx = [];
  hurt(room, i, roll || 1, fx);
  room.last = { by: i, n, ok: false, roll, fx, id: (room.last?.id || 0) + 1 };
  notes.push(`${p.name}: ${n}! ${SPELLS[n]} → 실패` + (roll ? ` 🎲${roll}` : '') + ` · 생명 −${roll || 1}`);
  if (p.life <= 0) return endRound(room, i, 'self', notes);
  return finishTurn(room, i, notes);
}

// ===== 공통 진입점 =====
function reset(room) {
  Object.assign(room, { round: 0, turn: null, stage: null, board: {}, removed: {}, pile: [], secret: [], chain: 0, last: null, winners: [], pauseUntil: null, roundWinner: null, nextStarter: 0 });
  for (const p of room.p) { p.stones = []; p.life = MAX_LIFE; p.secrets = []; p.score = 0; p.gain = 0; p.detail = ''; }
}

function start(room) {
  reset(room);
  room.phase = 'play';
  return deal(room, randomInt(room.p.length)).join(' · ');
}

function act(room, p, body) {
  if (room.phase !== 'play') throw Error('게임 중이 아닙니다.');
  const i = room.p.indexOf(p);
  if (room.stage !== 'cast' || room.turn !== i) throw Error('내 차례가 아닙니다.');
  if (body.action === 'aw-cast') {
    const n = Number(body.n);
    if (!SPELLS[n]) throw Error('1~8번 주문 중에서 골라 주세요.');
    if (n < room.chain) throw Error(`방금 ${room.chain}번을 외쳤으니 ${room.chain}번 이상만 외칠 수 있어요.`);
    return cast(room, i, n);
  }
  if (body.action === 'aw-end') {
    if (!room.chain) throw Error('주문을 한 번은 외쳐야 해요.');
    return finishTurn(room, i, [`${p.name}님이 차례를 끝냈어요`]);
  }
  throw Error('잘못된 요청입니다.');
}

// 시간 초과·나간 사람: 이어서 외치는 중이면 끝내고, 처음이면 남은 수가 가장 많은 주문을 외침
function auto(room) {
  if (room.phase !== 'play' || room.stage !== 'cast' || room.turn == null) return [];
  const i = room.turn, p = room.p[i];
  if (room.chain) return act(room, p, { action: 'aw-end' });
  // 내가 볼 수 있는 정보로 남은 개수 추정: 전체 − 공개 − 남의 돌
  const left = n => n - room.board[n] - room.p.reduce((s, q, k) => s + (k === i ? 0 : q.stones.filter(x => x === n).length), 0);
  let best = 8;
  for (let n = 8; n >= 1; n--) if (left(n) > left(best)) best = n;
  return act(room, p, { action: 'aw-cast', n: best });
}

function tick(room) {
  if (room.phase !== 'play') return [];
  if (room.stage === 'done' && room.pauseUntil && Date.now() >= room.pauseUntil) return deal(room, room.nextStarter);
  return [];
}

function view(room, viewer) {
  const me = room.p.indexOf(viewer);
  const done = room.stage === 'done' || room.phase === 'finished';
  return {
    round: room.round || 0, goal: GOAL, maxLife: MAX_LIFE, spells: SPELLS,
    turn: room.turn, turnId: room.turnId, stage: room.stage, chain: room.chain || 0,
    board: room.board || {}, removed: room.removed || {}, pileCount: (room.pile || []).length, secretCount: (room.secret || []).length,
    last: room.last, winners: room.winners || [], roundWinner: room.roundWinner, endKind: room.endKind || null, pauseUntil: room.pauseUntil,
    myCount: (viewer.stones || []).length,
    // 내 돌은 라운드가 끝나야 보여요
    myStones: done ? viewer.stones || [] : null,
    mySecrets: viewer.secrets || [],
    players: room.p.map((p, i) => ({
      life: p.life ?? MAX_LIFE, score: p.score ?? 0, gain: p.gain ?? 0, detail: p.detail || '',
      count: (p.stones || []).length,
      stones: i === me && !done ? null : p.stones || [],
      secretCount: (p.secrets || []).length,
    })),
  };
}

module.exports = {
  id: 'abracada-what', name: '아브라카왓', minPlayers: 2, maxPlayers: 5,
  turnActions: ['aw-cast', 'aw-end'],
  start, act, auto, tick, view, reset,
  _test: { SPELLS, newStones, deal, cast, effect, endRound, leftOf, rightOf },
};
