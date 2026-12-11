// 우노 — 공식 규칙 + 쌓기(같은 종류끼리만). 한 판 승부. 2~10명, 7장씩.
// 카드 108장: 4색(빨강·노랑·초록·파랑) × [0 1장, 1~9 2장씩, 건너뛰기·방향 바꾸기·+2 2장씩] + 와일드 4장 + 와일드 +4 4장.
// 색·숫자·기호가 맞으면 냄. 와일드는 언제든(색 고르기). 와일드 +4는 현재 색 카드가 없을 때만.
// 쌓기: +2 위에 +2, +4 위에 +4로 넘김(섞어서는 안 됨). 못 넘기면 쌓인 만큼 가져오고 차례 끝.
// 못 내면 1장 가져옴 → 그 카드를 낼 수 있으면 바로 내거나 넘김.
// 1장 남으면 '우노' 버튼 — 먼저 못 누르고 남이 누르면 2장 벌칙. 먼저 다 내면 우승.
const { randomInt } = require('node:crypto');

const HAND = 7;
const COLORS = ['R', 'Y', 'G', 'B'];
const COLOR_NAME = { R: '빨강', Y: '노랑', G: '초록', B: '파랑' };
const VAL_NAME = { skip: '건너뛰기', rev: '방향 바꾸기', d2: '+2', w: '와일드', w4: '와일드 +4' };

function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function newDeck() {
  const d = []; let id = 0;
  const add = (c, v) => d.push({ c, v, k: (c || 'X') + v + '_' + (id++) });
  for (const c of COLORS) {
    add(c, '0');
    for (let n = 1; n <= 9; n++) { add(c, String(n)); add(c, String(n)); }
    for (const v of ['skip', 'rev', 'd2']) { add(c, v); add(c, v); }
  }
  for (let k = 0; k < 4; k++) { add(null, 'w'); add(null, 'w4'); }
  return shuffle(d);
}
const isWild = c => c.v === 'w' || c.v === 'w4';
const label = c => (c.c ? COLOR_NAME[c.c] + ' ' : '') + (VAL_NAME[c.v] || c.v);
const ORDER = v => ({ skip: 10, rev: 11, d2: 12, w: 13, w4: 14 }[v] ?? Number(v));
const sortHand = h => h.sort((a, b) => (a.c ? COLORS.indexOf(a.c) : 9) - (b.c ? COLORS.indexOf(b.c) : 9) || ORDER(a.v) - ORDER(b.v));

function nextOf(room, i, steps = 1) { const n = room.p.length; return ((i + room.dir * steps) % n + n) % n; }

function drawOne(room) {
  if (!room.pile.length) {
    const top = room.discard.pop();
    room.pile = shuffle(room.discard.map(c => isWild(c) ? { ...c, chosen: undefined } : c));
    room.discard = top ? [top] : [];
  }
  return room.pile.pop() || null;
}
function give(room, i, n) {
  const got = [];
  for (let k = 0; k < n; k++) { const c = drawOne(room); if (!c) break; room.p[i].hand.push(c); got.push(c); }
  sortHand(room.p[i].hand);
  return got;
}

function canPlay(room, p, c) {
  if (room.stack > 0) return c.v === room.stackType; // 쌓기: 같은 종류만
  if (c.v === 'w') return true;
  if (c.v === 'w4') return !p.hand.some(x => x.c === room.color); // 현재 색 카드가 없을 때만
  return c.c === room.color || c.v === room.top.v;
}
function legal(room, p) {
  if (room.drawn) { const c = p.hand.find(x => x.k === room.drawn); return c && canPlay(room, p, c) ? [c] : []; }
  return p.hand.filter(c => canPlay(room, p, c));
}

function start(room) {
  reset(room);
  room.phase = 'play';
  const deck = newDeck();
  for (const p of room.p) p.hand = sortHand(deck.splice(-HAND));
  let top;
  for (;;) { top = deck.pop(); if (/^\d$/.test(top.v)) break; deck.unshift(top); } // 첫 카드는 숫자 카드로
  room.pile = deck; room.discard = [top]; room.top = top; room.color = top.c;
  room.turn = randomInt(room.p.length); room.turnId = 1;
  return `우노 시작 · 첫 카드 ${label(top)} · ${room.p[room.turn].name}님부터`;
}

function endTurn(room, i, steps = 1) {
  room.drawn = null;
  room.turn = nextOf(room, i, steps);
  room.turnId++;
}
function closeUno(room, actor) { if (room.uno && room.uno.i !== actor) room.uno = null; }

function play(room, i, key, color) {
  const p = room.p[i];
  const c = p.hand.find(x => x.k === key);
  if (!c) throw Error('카드를 골라 주세요.');
  if (room.drawn && c.k !== room.drawn) throw Error('방금 가져온 카드만 낼 수 있어요.');
  if (!canPlay(room, p, c)) {
    if (room.stack) throw Error(room.stackType === 'd2' ? '+2 위에는 +2만 쌓을 수 있어요.' : '+4 위에는 +4만 쌓을 수 있어요.');
    if (c.v === 'w4') throw Error(`와일드 +4는 ${COLOR_NAME[room.color]} 카드가 없을 때만 낼 수 있어요.`);
    throw Error('색이나 숫자·기호가 맞아야 해요.');
  }
  if (isWild(c) && !COLORS.includes(color)) throw Error('바꿀 색을 골라 주세요.');
  closeUno(room, i);
  p.hand = p.hand.filter(x => x !== c);
  const placed = isWild(c) ? { ...c, chosen: color } : c;
  room.discard.push(placed); room.top = placed;
  room.color = isWild(c) ? color : c.c;
  const notes = [];
  let text = `${p.name}: ${label(c)}` + (isWild(c) ? ` → ${COLOR_NAME[color]}` : '');
  if (c.v === 'd2' || c.v === 'w4') { room.stack += c.v === 'd2' ? 2 : 4; room.stackType = c.v; text += ` (쌓인 ${room.stack}장)`; }
  room.last = { by: i, k: c.k, text, id: (room.last?.id || 0) + 1 };
  notes.push(text);
  if (!p.hand.length) {
    room.phase = 'finished'; room.turn = null; room.turnId++;
    room.winners = [p.name]; notes.push(`🏆 ${p.name}님 우승!`);
    return notes;
  }
  if (p.hand.length === 1) room.uno = { i, called: false };
  const two = room.p.length === 2;
  if (c.v === 'rev') {
    if (two) { notes.push(`${p.name}님 한 번 더`); endTurn(room, i, 2); return notes; }
    room.dir *= -1; notes.push('↩ 방향이 바뀌었어요');
  }
  if (c.v === 'skip') { notes.push(`${room.p[nextOf(room, i)].name}님 건너뜀`); endTurn(room, i, 2); return notes; }
  endTurn(room, i);
  return notes;
}

function draw(room, i) {
  const p = room.p[i];
  if (room.drawn) throw Error('이미 1장 가져왔어요. 내거나 넘기세요.');
  closeUno(room, i);
  if (room.stack > 0) {
    const n = room.stack;
    const got = give(room, i, n);
    room.stack = 0; room.stackType = null;
    const text = `${p.name}님이 쌓인 ${got.length}장을 가져갔어요`;
    room.last = { by: i, k: null, text, id: (room.last?.id || 0) + 1 };
    if (room.uno?.i === i) room.uno = null;
    endTurn(room, i);
    return [text];
  }
  const [c] = give(room, i, 1);
  if (room.uno?.i === i) room.uno = null;
  const text = `${p.name}님이 1장 가져갔어요`;
  room.last = { by: i, k: null, text, id: (room.last?.id || 0) + 1 };
  if (c && canPlay(room, p, c)) { room.drawn = c.k; room.turnId++; return [text]; } // 낼 수 있으면 내거나 넘기기
  endTurn(room, i);
  return [text];
}

function pass(room, i) {
  if (!room.drawn) throw Error('먼저 1장 가져와야 해요.');
  endTurn(room, i);
  return [`${room.p[i].name}님이 넘겼어요`];
}

function callUno(room, i) {
  const u = room.uno;
  if (!u || u.called) throw Error('지금은 우노를 외칠 수 없어요.');
  const owner = room.p[u.i];
  if (u.i === i) { u.called = true; return [`☝️ ${owner.name}: 우노!`]; }
  room.uno = null;
  give(room, u.i, 2);
  return [`🫵 ${room.p[i].name}님이 먼저 외쳤어요! ${owner.name}님 2장 벌칙`];
}

// ===== 공통 진입점 =====
function reset(room) {
  Object.assign(room, { turn: null, pile: [], discard: [], top: null, color: null, dir: 1, stack: 0, stackType: null, drawn: null, uno: null, last: null, winners: [] });
  for (const p of room.p) p.hand = [];
}

function act(room, p, body) {
  if (room.phase !== 'play') throw Error('게임 중이 아닙니다.');
  const i = room.p.indexOf(p);
  if (body.action === 'uno-call') return callUno(room, i);
  if (room.turn !== i) throw Error('내 차례가 아닙니다.');
  if (body.action === 'uno-play') return play(room, i, body.key, body.color);
  if (body.action === 'uno-draw') return draw(room, i);
  if (body.action === 'uno-pass') return pass(room, i);
  throw Error('잘못된 요청입니다.');
}

// 시간 초과·나간 사람: 1장 가져온 뒤면 넘기기, 아니면 가져오기(쌓였으면 다 가져옴)
function auto(room) {
  if (room.phase !== 'play' || room.turn == null) return [];
  const i = room.turn;
  if (room.drawn) return pass(room, i);
  return draw(room, i);
}

function view(room, viewer) {
  const me = room.p.indexOf(viewer);
  const myTurn = room.phase === 'play' && room.turn === me;
  return {
    turn: room.turn, turnId: room.turnId, top: room.top, color: room.color, dir: room.dir || 1,
    stack: room.stack || 0, stackType: room.stackType, pileCount: (room.pile || []).length,
    drawn: myTurn ? room.drawn : null, waitingDrawn: !!room.drawn,
    uno: room.uno ? { i: room.uno.i, called: room.uno.called } : null,
    last: room.last, winners: room.winners || [],
    hand: viewer.hand || [],
    legalKeys: myTurn ? legal(room, viewer).map(c => c.k) : [],
    players: room.p.map(p => ({ count: (p.hand || []).length })),
  };
}

module.exports = {
  id: 'uno', name: '우노', minPlayers: 2, maxPlayers: 10,
  turnActions: ['uno-play', 'uno-draw', 'uno-pass'],
  start, act, auto, view, reset,
  _test: { newDeck, canPlay, label },
};
