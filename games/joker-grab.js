// 조커잡기 (도둑잡기) — 트럼프 52장 + 조커 1장. 2~8명.
// 카드를 모두 나눠 주고, 같은 숫자 2장씩은 자동으로 버림.
// 내 차례에 다음 사람의 뒤집힌 카드 중 1장을 골라 가져옴 → 짝이 맞으면 자동으로 버림 → 가져간 사람 차례가 아니라 '카드를 뺏긴 사람'이 다음 차례.
// 카드를 다 버린 사람은 빠짐(안전). 마지막에 조커를 든 1명이 패배.
const { randomInt } = require('node:crypto');

const SUITS = ['S', 'H', 'D', 'C'];
const RANK_NAME = r => ({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' }[r] || String(r));

function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function newDeck() {
  const d = [];
  for (const s of SUITS) for (let r = 1; r <= 13; r++) d.push({ s, r, k: s + r });
  d.push({ s: 'J', r: 0, k: 'JK' });
  return shuffle(d);
}
const label = c => c.s === 'J' ? '조커' : RANK_NAME(c.r);

// 같은 숫자 2장씩 버리기 — 버린 숫자 목록을 돌려줌
function discardPairs(p) {
  const by = {};
  for (const c of p.hand) if (c.s !== 'J') (by[c.r] = by[c.r] || []).push(c);
  const gone = [];
  for (const r of Object.keys(by)) {
    const list = by[r];
    while (list.length >= 2) { const a = list.pop(), b = list.pop(); gone.push(a, b); }
  }
  p.hand = p.hand.filter(c => !gone.includes(c));
  p.pairs += gone.length / 2;
  return gone;
}

const active = room => room.p.map((_, i) => i).filter(i => room.p[i].hand.length > 0);
function nextActive(room, i) {
  const n = room.p.length;
  for (let s = 1; s <= n; s++) { const k = (i + s) % n; if (room.p[k].hand.length) return k; }
  return i;
}

function start(room) {
  reset(room);
  room.phase = 'play';
  const deck = newDeck();
  let k = 0;
  while (deck.length) { room.p[k % room.p.length].hand.push(deck.pop()); k++; }
  for (const p of room.p) { discardPairs(p); shuffle(p.hand); }
  // 처음부터 다 버린 사람 처리
  const notes = ['조커잡기 시작 · 같은 숫자 2장씩은 자동으로 버렸어요'];
  for (const p of room.p) if (!p.hand.length) { p.place = ++room.safeCount; notes.push(`${p.name}님은 처음부터 다 버려서 빠졌어요`); }
  if (checkEnd(room, notes)) return notes.join(' · ');
  let t = randomInt(room.p.length);
  if (!room.p[t].hand.length) t = nextActive(room, t);
  room.turn = t; room.turnId = 1;
  notes.push(`${room.p[t].name}님부터`);
  return notes.join(' · ');
}

function checkEnd(room, notes) {
  const left = active(room);
  if (left.length > 1) return false;
  const loser = left[0];
  room.phase = 'finished'; room.turn = null; room.turnId = (room.turnId || 0) + 1;
  room.loser = loser ?? null;
  room.winners = room.p.filter((_, i) => i !== loser).map(p => p.name);
  if (loser != null) notes.push(`🃏 ${room.p[loser].name}님이 조커를 들고 졌어요!`);
  return true;
}

function pick(room, i, pos) {
  const p = room.p[i];
  const from = nextActive(room, i);
  const target = room.p[from];
  if (from === i) throw Error('가져올 사람이 없어요.');
  pos = Number(pos);
  if (!Number.isInteger(pos) || pos < 0 || pos >= target.hand.length) throw Error('가져올 카드를 골라 주세요.');
  const [c] = target.hand.splice(pos, 1);
  shuffle(target.hand); // 뺏긴 사람 카드 순서는 다시 섞음 (위치로 조커를 추적 못 하게)
  p.hand.push(c);
  const gone = discardPairs(p);
  shuffle(p.hand);
  const notes = [];
  const matched = gone.length > 0;
  room.last = { by: i, from, matched, rank: matched ? c.r : null, joker: c.s === 'J', id: (room.last?.id || 0) + 1 };
  // 조커를 뽑았는지는 뽑은 사람만 알아야 하니 공개 기록에는 안 씀
  notes.push(matched ? `${p.name}님이 ${target.name}님 카드를 뽑아 ${label(c)} 짝을 버렸어요` : `${p.name}님이 ${target.name}님 카드를 뽑았어요`);
  for (const k of [i, from]) {
    const q = room.p[k];
    if (!q.hand.length && !q.place) { q.place = ++room.safeCount; notes.push(`🎉 ${q.name}님 다 버려서 빠졌어요 (${q.place}번째)`); }
  }
  if (checkEnd(room, notes)) return notes;
  // 다음 차례: 카드를 뺏긴 사람(이미 빠졌으면 그다음 사람)
  room.turn = room.p[from].hand.length ? from : nextActive(room, from);
  room.turnId++;
  return notes;
}

// ===== 공통 진입점 =====
function reset(room) {
  Object.assign(room, { turn: null, last: null, winners: [], loser: null, safeCount: 0 });
  for (const p of room.p) { p.hand = []; p.pairs = 0; p.place = null; }
}

function act(room, p, body) {
  if (room.phase !== 'play') throw Error('게임 중이 아닙니다.');
  const i = room.p.indexOf(p);
  if (room.turn !== i) throw Error('내 차례가 아닙니다.');
  if (body.action === 'jg-pick') return pick(room, i, body.pos);
  throw Error('잘못된 요청입니다.');
}

function auto(room) {
  if (room.phase !== 'play' || room.turn == null) return [];
  const i = room.turn, from = nextActive(room, i);
  return pick(room, i, randomInt(room.p[from].hand.length));
}

function view(room, viewer) {
  const me = room.p.indexOf(viewer);
  const playing = room.phase === 'play';
  const from = playing && room.turn != null ? nextActive(room, room.turn) : null;
  const order = { J: 99 };
  return {
    turn: room.turn, turnId: room.turnId, from,
    last: room.last ? { ...room.last, joker: room.last.by === me ? room.last.joker : undefined } : null,
    winners: room.winners || [], loser: room.loser ?? null,
    // 내 카드는 보기 좋게 정렬해서 보여 줌 (서버의 실제 순서는 섞여 있어 남이 위치로 알 수 없음)
    hand: [...(viewer.hand || [])].sort((a, b) => (order[a.s] || a.r) - (order[b.s] || b.r)),
    players: room.p.map(p => ({ count: (p.hand || []).length, pairs: p.pairs || 0, place: p.place || null, hand: !playing && room.phase === 'finished' ? p.hand : undefined })),
  };
}

module.exports = {
  id: 'joker-grab', name: '조커잡기', minPlayers: 2, maxPlayers: 8,
  turnActions: ['jg-pick'],
  start, act, auto, view, reset,
  _test: { newDeck, discardPairs, nextActive },
};
