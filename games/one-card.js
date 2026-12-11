// 원카드 (한국식 기본 규칙)
// 카드 54장: 트럼프 52장 + 흑백 조커 + 컬러 조커. 2~6명, 7장씩.
// 같은 무늬나 같은 숫자를 냄. 조커는 언제든 낼 수 있고, 조커 다음 사람은 아무 카드나 냄.
// 공격: 2 → 2장, A → 3장, 흑백 조커 → 5장, 컬러 조커 → 7장. 공격받으면 같거나 더 센 공격 카드로 막아 넘기거나(누적) 다 먹음.
//   세기: 2 < A < 흑백 조커 < 컬러 조커. 2·A로 막을 땐 무늬나 숫자가 맞아야 함.
// 7: 무늬 바꾸기 · J: 다음 사람 건너뛰기 · Q: 방향 바꾸기(2명이면 한 번 더) · K: 한 번 더 내기
// 못 내면(안 내면) 1장 가져오고 차례 끝. 1장 남으면 '원카드' 버튼 — 먼저 못 누르고 남이 누르면 1장 벌칙.
// 손패가 20장을 넘으면 파산(탈락). 먼저 다 내거나 혼자 남으면 우승.
const { randomInt } = require('node:crypto');

const HAND = 7;
const BANKRUPT = 20;
const SUITS = ['S', 'H', 'D', 'C'];
const SUIT_NAME = { S: '스페이드', H: '하트', D: '다이아', C: '클로버' };
const RANK_NAME = r => ({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' }[r] || String(r));
const ATTACK = { 2: 2, 1: 3, BJ: 5, CJ: 7 };
const STRENGTH = { 2: 1, 1: 2, BJ: 3, CJ: 4 };

function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function newDeck() {
  const d = [];
  for (const s of SUITS) for (let r = 1; r <= 13; r++) d.push({ s, r, k: s + r });
  d.push({ s: 'J', r: 0, k: 'BJ' }, { s: 'J', r: 0, k: 'CJ' });
  return shuffle(d);
}
const isJoker = c => c.s === 'J';
const attackKey = c => isJoker(c) ? c.k : (c.r === 2 || c.r === 1) ? c.r : null;
const isAttack = c => attackKey(c) !== null;
const label = c => isJoker(c) ? (c.k === 'BJ' ? '흑백 조커' : '컬러 조커') : SUIT_NAME[c.s] + ' ' + RANK_NAME(c.r);
const sortHand = h => h.sort((a, b) => (SUITS.indexOf(a.s) + (isJoker(a) ? 9 : 0)) - (SUITS.indexOf(b.s) + (isJoker(b) ? 9 : 0)) || a.r - b.r || a.k.localeCompare(b.k));

const alive = room => room.p.map((p, i) => i).filter(i => !room.p[i].out);
function nextOf(room, i, steps = 1) {
  const n = room.p.length;
  let k = i;
  for (let s = 0; s < steps; s++) {
    do { k = (k + room.dir + n) % n; } while (room.p[k].out && k !== i);
  }
  return k;
}

function drawOne(room) {
  if (!room.pile.length) {
    // 더미가 떨어지면 버린 카드(맨 위 빼고)를 섞어서 다시 씀
    const top = room.discard.pop();
    room.pile = shuffle(room.discard);
    room.discard = top ? [top] : [];
  }
  return room.pile.pop() || null;
}
function give(room, i, n) {
  const p = room.p[i];
  let got = 0;
  for (let k = 0; k < n; k++) { const c = drawOne(room); if (!c) break; p.hand.push(c); got++; }
  sortHand(p.hand);
  return got;
}

function canPlay(room, c) {
  const top = room.top;
  if (room.attack > 0) {
    const key = attackKey(c);
    if (key === null || STRENGTH[key] < room.attackStr) return false;
    if (isJoker(c)) return true;
    return c.s === room.suit || c.r === top.r;
  }
  if (isJoker(c) || room.free) return true;
  return c.s === room.suit || (!isJoker(top) && c.r === top.r);
}
const legal = (room, p) => p.hand.filter(c => canPlay(room, c));

// ===== 진행 =====
function start(room) {
  reset(room);
  room.phase = 'play';
  const deck = newDeck();
  for (const p of room.p) p.hand = sortHand(deck.splice(-HAND));
  // 첫 카드는 특수 카드가 아닌 숫자 카드로
  let top;
  for (;;) { top = deck.pop(); if (!isJoker(top) && ![1, 2, 7, 11, 12, 13].includes(top.r)) break; deck.unshift(top); }
  room.pile = deck; room.discard = [top]; room.top = top; room.suit = top.s;
  room.turn = randomInt(room.p.length); room.turnId = 1;
  return `원카드 시작 · 첫 카드 ${label(top)} · ${room.p[room.turn].name}님부터`;
}

function endTurn(room, i, skip = 1) {
  room.kMode = false;
  room.turn = nextOf(room, i, skip);
  room.turnId++;
}

function bankruptCheck(room, i, notes) {
  const p = room.p[i];
  if (p.hand.length <= BANKRUPT) return false;
  p.out = true; p.place = 'bankrupt';
  room.pile.unshift(...shuffle(p.hand)); p.hand = [];
  notes.push(`💥 ${p.name}님 파산! (손패 ${BANKRUPT}장 초과)`);
  const left = alive(room);
  if (left.length === 1) { finish(room, left[0], notes); return true; }
  return false;
}

function finish(room, w, notes) {
  room.phase = 'finished'; room.turn = null; room.turnId++;
  room.winners = [room.p[w].name];
  notes.push(`🏆 ${room.p[w].name}님 우승!`);
}

function play(room, i, key, suit) {
  const p = room.p[i];
  const c = p.hand.find(x => x.k === key);
  if (!c) throw Error('카드를 골라 주세요.');
  if (!canPlay(room, c)) throw Error(room.attack ? `공격을 막으려면 더 센 공격 카드를 내야 해요.` : '같은 무늬나 같은 숫자만 낼 수 있어요.');
  if (c.r === 7 && !SUITS.includes(suit)) throw Error('7은 바꿀 무늬를 골라야 해요.');
  const notes = [];
  closeOneCard(room, i);
  p.hand = p.hand.filter(x => x !== c);
  room.discard.push(c); room.top = c;
  room.free = false;
  room.suit = isJoker(c) ? null : c.r === 7 ? suit : c.s;
  let text = `${p.name}: ${label(c)}`;
  if (isAttack(c)) {
    room.attack += ATTACK[attackKey(c)]; room.attackStr = STRENGTH[attackKey(c)];
    text += ` → 공격 ${room.attack}장`;
  }
  if (c.r === 7) text += ` → ${SUIT_NAME[suit]}로 바꿈`;
  room.last = { by: i, k: c.k, text, id: (room.last?.id || 0) + 1 };
  notes.push(text);
  if (!p.hand.length) { finish(room, i, notes); return notes; }
  if (p.hand.length === 1) room.oneCard = { i, called: false };
  const two = alive(room).length === 2;
  if (c.r === 13 || (c.r === 12 && two)) { room.kMode = true; room.turnId++; notes.push(`${p.name}님 한 번 더!`); return notes; }
  if (c.r === 12) { room.dir *= -1; notes.push('↩ 방향이 바뀌었어요'); endTurn(room, i); return notes; }
  if (c.r === 11) { notes.push(`${room.p[nextOf(room, i)].name}님 건너뜀`); endTurn(room, i, 2); return notes; }
  endTurn(room, i);
  return notes;
}

function draw(room, i) {
  const p = room.p[i];
  const notes = [];
  closeOneCard(room, i);
  if (room.attack > 0) {
    const n = room.attack;
    const got = give(room, i, n);
    notes.push(`${p.name}님이 공격을 맞아 ${got}장 가져갔어요`);
    room.attack = 0; room.attackStr = 0;
    if (isJoker(room.top)) room.free = true; // 조커 공격을 받은 뒤엔 아무 카드나
  } else {
    give(room, i, 1);
    notes.push(`${p.name}님이 1장 가져갔어요`);
  }
  room.last = { by: i, k: null, text: notes[0], id: (room.last?.id || 0) + 1 };
  if (p.hand.length > 1 && room.oneCard?.i === i) room.oneCard = null;
  if (bankruptCheck(room, i, notes)) return notes;
  endTurn(room, i);
  return notes;
}

// 원카드 외치기: 다음 사람이 움직이기 전까지. 본인이 먼저 누르면 안전, 남이 먼저 누르면 1장 벌칙
function closeOneCard(room, actor) {
  if (room.oneCard && room.oneCard.i !== actor) room.oneCard = null;
}
function callOneCard(room, i) {
  const oc = room.oneCard;
  if (!oc || oc.called) throw Error('지금은 원카드를 외칠 수 없어요.');
  const owner = room.p[oc.i];
  if (oc.i === i) { oc.called = true; return [`☝️ ${owner.name}: 원카드!`]; }
  room.oneCard = null;
  give(room, oc.i, 1);
  return [`🫵 ${room.p[i].name}님이 먼저 외쳤어요! ${owner.name}님 1장 벌칙`];
}

// ===== 공통 진입점 =====
function reset(room) {
  Object.assign(room, { turn: null, pile: [], discard: [], top: null, suit: null, free: false, attack: 0, attackStr: 0, dir: 1, kMode: false, oneCard: null, last: null, winners: [] });
  for (const p of room.p) { p.hand = []; p.out = false; p.place = null; }
}

function act(room, p, body) {
  if (room.phase !== 'play') throw Error('게임 중이 아닙니다.');
  const i = room.p.indexOf(p);
  if (body.action === 'oc-call') return callOneCard(room, i);
  if (room.turn !== i) throw Error('내 차례가 아닙니다.');
  if (body.action === 'oc-play') return play(room, i, body.key, body.suit);
  if (body.action === 'oc-draw') return draw(room, i);
  throw Error('잘못된 요청입니다.');
}

// 시간 초과·나간 사람: 공격이면 맞고, K로 한 번 더 중이면 낼 수 있는 카드, 아니면 1장 가져오기
function auto(room) {
  if (room.phase !== 'play' || room.turn == null) return [];
  const i = room.turn, p = room.p[i];
  if (room.kMode && !room.attack) {
    const opts = legal(room, p);
    if (opts.length) { const c = opts[0]; return play(room, i, c.k, c.r === 7 ? c.s : undefined); }
  }
  return draw(room, i);
}

function view(room, viewer) {
  const me = room.p.indexOf(viewer);
  const myTurn = room.phase === 'play' && room.turn === me;
  return {
    turn: room.turn, turnId: room.turnId, top: room.top, suit: room.suit, free: !!room.free,
    attack: room.attack || 0, dir: room.dir || 1, kMode: !!room.kMode, pileCount: (room.pile || []).length,
    oneCard: room.oneCard ? { i: room.oneCard.i, called: room.oneCard.called } : null,
    last: room.last, winners: room.winners || [],
    hand: viewer.hand || [],
    legalKeys: myTurn ? legal(room, viewer).map(c => c.k) : [],
    bankrupt: BANKRUPT,
    players: room.p.map(p => ({ count: (p.hand || []).length, out: !!p.out })),
  };
}

module.exports = {
  id: 'one-card', name: '원카드', minPlayers: 2, maxPlayers: 6,
  turnActions: ['oc-play', 'oc-draw'],
  start, act, auto, view, reset,
  _test: { newDeck, canPlay, label, ATTACK, STRENGTH, nextOf },
};
