// 폭탄고양이 (Exploding Kittens 기본판) — 2~5명
// 카드 56장: 폭탄 고양이 4 · 해제 6 · 안 돼 5 · 공격 4 · 건너뛰기 4 · 부탁 4 · 섞기 4 · 미래 보기 5 · 고양이 5종 × 4
// 준비: 각자 해제 1장 + 7장. 폭탄 고양이는 (인원 − 1)장만, 남은 해제는 2~3명이면 2장, 4~5명이면 전부 더미에 섞음.
// 차례: 카드를 원하는 만큼 낸 뒤, 더미에서 1장 뽑으면 차례 끝. 폭탄 고양이를 뽑으면 해제로 막고 원하는 위치에 몰래 다시 넣거나, 없으면 탈락.
// 안 돼: 폭탄 고양이·해제를 뺀 모든 카드(고양이 조합 포함)를 취소. 안 돼를 안 돼로 뒤집을 수도 있음. 카드가 나오면 3초 동안 누구나 낼 수 있음.
// 고양이: 같은 2장 → 고른 사람 카드 무작위 1장 / 같은 3장 → 카드 이름을 말해서 있으면 받기 / 서로 다른 5장 → 버린 카드에서 1장 가져오기
// 마지막까지 살아남은 1명이 우승.
const { randomInt } = require('node:crypto');

const NOPE_MS = 3000;
const HAND = 7;
const CATS = ['taco', 'melon', 'potato', 'beard', 'rainbow'];
const NAME = {
  kitten: '폭탄 고양이', defuse: '해제', nope: '안 돼', attack: '공격', skip: '건너뛰기', favor: '부탁', shuffle: '섞기', future: '미래 보기',
  taco: '타코 고양이', melon: '수박 고양이', potato: '감자 고양이', beard: '수염 고양이', rainbow: '무지개 고양이',
};
const COUNTS = { kitten: 4, defuse: 6, nope: 5, attack: 4, skip: 4, favor: 4, shuffle: 4, future: 5, taco: 4, melon: 4, potato: 4, beard: 4, rainbow: 4 };
const ORDER = ['defuse', 'nope', 'attack', 'skip', 'favor', 'shuffle', 'future', ...CATS, 'kitten'];

function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function allCards() {
  const d = []; let id = 0;
  for (const [t, n] of Object.entries(COUNTS)) for (let k = 0; k < n; k++) d.push({ t, k: t + (id++) });
  return d;
}
const sortHand = h => h.sort((a, b) => ORDER.indexOf(a.t) - ORDER.indexOf(b.t) || a.k.localeCompare(b.k, 'en', { numeric: true }));
const isCat = t => CATS.includes(t);
const alive = room => room.p.map((_, i) => i).filter(i => !room.p[i].out);
function nextAlive(room, i) {
  const n = room.p.length;
  for (let s = 1; s <= n; s++) { const k = (i + s) % n; if (!room.p[k].out) return k; }
  return i;
}
const ev = (room, text, extra = {}) => { room.last = { text, id: (room.last?.id || 0) + 1, ...extra }; return text; };

function start(room) {
  reset(room);
  room.phase = 'play';
  const n = room.p.length;
  const cards = allCards();
  const kittens = cards.filter(c => c.t === 'kitten');
  const defuses = cards.filter(c => c.t === 'defuse');
  const deck = shuffle(cards.filter(c => c.t !== 'kitten' && c.t !== 'defuse'));
  for (const p of room.p) { p.hand = deck.splice(-HAND); p.hand.push(defuses.pop()); sortHand(p.hand); }
  const extra = n <= 3 ? 2 : defuses.length;
  deck.push(...defuses.slice(0, extra), ...kittens.slice(0, n - 1));
  room.pile = shuffle(deck);
  room.discard = [];
  room.kittensLeft = n - 1;
  room.cur = randomInt(n); room.turn = room.cur; room.turnsLeft = 1; room.turnId = 1;
  room.stage = 'turn';
  return `폭탄고양이 시작 · 폭탄 고양이 ${n - 1}장 · ${room.p[room.cur].name}님부터`;
}

// 다음 사람에게 넘김 (공격이면 turns만큼)
function passTurn(room, turns = 1) {
  room.cur = nextAlive(room, room.cur);
  room.turn = room.cur; room.turnsLeft = turns; room.stage = 'turn'; room.turnId++;
}
// 내 차례 하나를 끝냄 (뽑기·건너뛰기)
function endOneTurn(room) {
  room.turnsLeft--;
  if (room.turnsLeft > 0) { room.turn = room.cur; room.stage = 'turn'; room.turnId++; return; }
  passTurn(room, 1);
}

function takeFrom(p, keys) {
  const got = [];
  for (const k of keys) { const i = p.hand.findIndex(c => c.k === k); if (i < 0) throw Error('가진 카드만 낼 수 있어요.'); got.push(p.hand.splice(i, 1)[0]); }
  return got;
}

// ===== 카드 내기 (안 돼 대기 시간을 거쳐서 실행) =====
function playCards(room, i, body) {
  const p = room.p[i];
  const keys = [...new Set(body.keys || [])];
  const cards = keys.map(k => p.hand.find(c => c.k === k));
  if (!cards.length || cards.some(c => !c)) throw Error('낼 카드를 골라 주세요.');
  const types = cards.map(c => c.t);
  let kind, target = null, want = null;
  if (cards.length === 1) {
    kind = types[0];
    if (['kitten', 'defuse', 'nope'].includes(kind)) throw Error(kind === 'nope' ? '안 돼는 누가 카드를 냈을 때만 낼 수 있어요.' : `${NAME[kind]}는 직접 낼 수 없어요.`);
    if (isCat(kind)) throw Error('고양이 카드는 같은 것 2장이나 3장, 또는 서로 다른 5장으로 내요.');
  } else if (cards.length === 2 || cards.length === 3) {
    if (!types.every(t => t === types[0])) throw Error('같은 카드 2장이나 3장이어야 해요.');
    if (['kitten', 'defuse'].includes(types[0])) throw Error('이 카드는 조합으로 낼 수 없어요.');
    kind = cards.length === 2 ? 'pair' : 'triple';
  } else if (cards.length === 5) {
    if (new Set(types).size !== 5 || types.includes('kitten')) throw Error('서로 다른 카드 5장이어야 해요.');
    if (!room.discard.length) throw Error('버린 카드가 없어요.');
    kind = 'five';
  } else throw Error('카드 1장, 같은 카드 2·3장, 서로 다른 카드 5장만 낼 수 있어요.');
  if (['favor', 'pair', 'triple'].includes(kind)) {
    target = Number(body.target);
    if (!Number.isInteger(target) || target === i || !room.p[target] || room.p[target].out) throw Error('카드를 받아올 사람을 골라 주세요.');
    if (!room.p[target].hand.length) throw Error(`${room.p[target].name}님은 카드가 없어요.`);
  }
  if (kind === 'triple') {
    want = body.want;
    if (!NAME[want] || want === 'kitten') throw Error('달라고 할 카드를 골라 주세요.');
  }
  takeFrom(p, keys);
  room.discard.push(...cards);
  room.pending = { by: i, kind, target, want, nopes: 0, until: Date.now() + NOPE_MS, cards: types };
  room.stage = 'nope'; room.turnId++;
  const desc = describe(room, room.pending);
  return [ev(room, `${p.name}: ${desc} — 3초 안에 안 돼?`)];
}

function describe(room, pd) {
  const t = pd.target != null ? room.p[pd.target].name + '님' : '';
  return {
    attack: '⚔️ 공격', skip: '⏭️ 건너뛰기', shuffle: '🔀 섞기', future: '🔮 미래 보기',
    favor: `🙏 ${t}에게 부탁`, pair: `🐱 고양이 2장 → ${t} 카드 1장 뽑기`,
    triple: `🐱 고양이 3장 → ${t}에게 '${NAME[pd.want]}' 달라고 하기`, five: '🐱 서로 다른 5장 → 버린 카드에서 가져오기',
  }[pd.kind];
}

function nope(room, i) {
  const pd = room.pending, p = room.p[i];
  if (!pd || room.stage !== 'nope') throw Error('지금은 안 돼를 낼 수 없어요.');
  if (p.out) throw Error('탈락해서 낼 수 없어요.');
  const c = p.hand.find(x => x.t === 'nope');
  if (!c) throw Error('안 돼 카드가 없어요.');
  takeFrom(p, [c.k]);
  room.discard.push(c);
  pd.nopes++; pd.until = Date.now() + NOPE_MS; room.turnId++;
  return [ev(room, `🙅 ${p.name}: 안 돼!` + (pd.nopes % 2 ? ' (취소됨)' : ' (다시 살아남)'))];
}

// 3초가 지나면 실행 (안 돼가 홀수면 취소)
function resolve(room) {
  const pd = room.pending; room.pending = null;
  const p = room.p[pd.by];
  if (pd.nopes % 2) { room.stage = 'turn'; room.turn = room.cur; room.turnId++; return [ev(room, `${p.name}님의 ${describe(room, pd)} 취소됨`)]; }
  const notes = [];
  room.stage = 'turn'; room.turn = room.cur;
  if (pd.kind === 'attack') {
    // 공격받은 중에 공격하면 남은 차례 + 2를 넘김
    const turns = (room.turnsLeft > 1 ? room.turnsLeft : 0) + 2;
    passTurn(room, turns);
    notes.push(ev(room, `⚔️ ${p.name}님 공격! ${room.p[room.cur].name}님 ${turns}번 연속 차례`));
  } else if (pd.kind === 'skip') {
    notes.push(ev(room, `⏭️ ${p.name}님 건너뛰기`));
    endOneTurn(room);
  } else if (pd.kind === 'shuffle') {
    shuffle(room.pile); room.future = null;
    notes.push(ev(room, `🔀 ${p.name}님이 더미를 섞었어요`)); room.turnId++;
  } else if (pd.kind === 'future') {
    room.future = { i: pd.by, cards: room.pile.slice(-3).reverse().map(c => c.t) };
    notes.push(ev(room, `🔮 ${p.name}님이 더미 위 3장을 몰래 봤어요`)); room.turnId++;
  } else if (pd.kind === 'favor') {
    const tp = room.p[pd.target];
    if (!tp.hand.length || tp.out) { notes.push(ev(room, `${tp.name}님은 줄 카드가 없어요`)); room.turnId++; }
    else { room.stage = 'favor'; room.favor = { from: pd.target, to: pd.by }; room.turn = pd.target; room.turnId++; notes.push(ev(room, `🙏 ${tp.name}님이 ${p.name}님에게 줄 카드를 고르는 중`)); }
  } else if (pd.kind === 'pair') {
    const tp = room.p[pd.target];
    if (tp.hand.length) {
      const [c] = tp.hand.splice(randomInt(tp.hand.length), 1);
      p.hand.push(c); sortHand(p.hand);
      room.secretMsg = { i: pd.by, text: `${tp.name}님에게서 '${NAME[c.t]}'을(를) 뽑았어요`, id: (room.secretMsg?.id || 0) + 1, at: Date.now() };
      room.secretMsg2 = { i: pd.target, text: `${p.name}님이 내 '${NAME[c.t]}'을(를) 가져갔어요`, id: (room.secretMsg2?.id || 0) + 1, at: Date.now() };
    }
    notes.push(ev(room, `🐱 ${p.name}님이 ${tp.name}님 카드 1장을 뽑았어요`)); room.turnId++;
  } else if (pd.kind === 'triple') {
    const tp = room.p[pd.target];
    const idx = tp.hand.findIndex(c => c.t === pd.want);
    if (idx >= 0) { const [c] = tp.hand.splice(idx, 1); p.hand.push(c); sortHand(p.hand); notes.push(ev(room, `🐱 ${tp.name}님에게 '${NAME[pd.want]}'이(가) 있어서 받았어요!`)); }
    else notes.push(ev(room, `🐱 ${tp.name}님에게 '${NAME[pd.want]}'이(가) 없어요`));
    room.turnId++;
  } else if (pd.kind === 'five') {
    room.stage = 'pickDiscard'; room.turn = pd.by; room.turnId++;
    notes.push(ev(room, `🐱 ${p.name}님이 버린 카드에서 고르는 중`));
  }
  return notes;
}

function giveFavor(room, i, key) {
  const f = room.favor;
  if (room.stage !== 'favor' || f.from !== i) throw Error('지금은 카드를 줄 차례가 아니에요.');
  const from = room.p[f.from], to = room.p[f.to];
  const [c] = takeFrom(from, [key]);
  to.hand.push(c); sortHand(to.hand);
  room.favor = null; room.stage = 'turn'; room.turn = room.cur; room.turnId++;
  room.secretMsg = { i: f.to, text: `${from.name}님이 '${NAME[c.t]}'을(를) 줬어요`, id: (room.secretMsg?.id || 0) + 1, at: Date.now() };
  return [ev(room, `🙏 ${from.name}님이 ${to.name}님에게 카드 1장을 줬어요`)];
}

function pickDiscard(room, i, key) {
  if (room.stage !== 'pickDiscard' || room.cur !== i) throw Error('지금은 고를 수 없어요.');
  const idx = room.discard.findIndex(c => c.k === key && c.t !== 'kitten');
  if (idx < 0) throw Error('버린 카드 중에서 골라 주세요.');
  const [c] = room.discard.splice(idx, 1);
  room.p[i].hand.push(c); sortHand(room.p[i].hand);
  room.stage = 'turn'; room.turn = room.cur; room.turnId++;
  return [ev(room, `🐱 ${room.p[i].name}님이 버린 카드에서 '${NAME[c.t]}'을(를) 가져왔어요`)];
}

// ===== 뽑기 =====
function drawCard(room, i) {
  const p = room.p[i];
  const c = room.pile.pop();
  // 미래 보기로 본 카드는 맨 위부터 하나씩 빠짐
  if (room.future) { room.future.cards.shift(); if (!room.future.cards.length) room.future = null; }
  if (c.t !== 'kitten') {
    p.hand.push(c); sortHand(p.hand);
    room.secretMsg = { i, text: `'${NAME[c.t]}'을(를) 뽑았어요`, id: (room.secretMsg?.id || 0) + 1, at: Date.now() };
    const note = ev(room, `${p.name}님이 카드를 뽑았어요`);
    endOneTurn(room);
    return [note];
  }
  // 폭탄 고양이!
  const d = p.hand.findIndex(x => x.t === 'defuse');
  if (d >= 0) {
    room.discard.push(p.hand.splice(d, 1)[0]);
    room.held = c; room.stage = 'defuse'; room.turn = i; room.turnId++;
    return [ev(room, `💣 ${p.name}님이 폭탄 고양이를 뽑았지만 해제했어요! 다시 넣을 곳을 고르는 중`, { boom: true })];
  }
  p.out = true; p.place = alive(room).length + 1;
  room.discard.push(c, ...p.hand); p.hand = [];
  room.kittensLeft--;
  const notes = [ev(room, `💥 ${p.name}님 폭발! 탈락`, { boom: true })];
  const left = alive(room);
  if (left.length === 1) {
    room.phase = 'finished'; room.turn = null; room.stage = null; room.turnId++;
    room.winners = [room.p[left[0]].name];
    notes.push(`🏆 ${room.p[left[0]].name}님 우승!`);
    return notes;
  }
  passTurn(room, 1);
  return notes;
}

function placeKitten(room, i, pos) {
  if (room.stage !== 'defuse' || room.cur !== i) throw Error('지금은 넣을 수 없어요.');
  const n = room.pile.length;
  pos = pos === 'random' ? randomInt(n + 1) : Number(pos); // 0 = 맨 위
  if (!Number.isInteger(pos) || pos < 0 || pos > n) throw Error('넣을 위치를 골라 주세요.');
  room.pile.splice(n - pos, 0, room.held); room.held = null;
  room.future = null;
  room.secretMsg = { i, text: `폭탄 고양이를 위에서 ${pos + 1}번째에 넣었어요`, id: (room.secretMsg?.id || 0) + 1, at: Date.now() };
  const note = ev(room, `🧯 ${room.p[i].name}님이 폭탄 고양이를 더미에 몰래 다시 넣었어요`);
  endOneTurn(room);
  return [note];
}

// ===== 공통 진입점 =====
function reset(room) {
  Object.assign(room, { cur: null, turn: null, turnsLeft: 1, stage: null, pile: [], discard: [], pending: null, favor: null, held: null, future: null, last: null, secretMsg: null, secretMsg2: null, winners: [], kittensLeft: 0 });
  for (const p of room.p) { p.hand = []; p.out = false; p.place = null; }
}

function act(room, p, body) {
  if (room.phase !== 'play') throw Error('게임 중이 아닙니다.');
  const i = room.p.indexOf(p);
  if (body.action === 'ek-nope') return nope(room, i);
  if (body.action === 'ek-give') return giveFavor(room, i, body.key);
  if (room.turn !== i) throw Error('내 차례가 아닙니다.');
  if (body.action === 'ek-place') return placeKitten(room, i, body.pos);
  if (body.action === 'ek-pick') return pickDiscard(room, i, body.key);
  if (room.stage !== 'turn') throw Error('잠시만요, 다른 일이 진행 중이에요.');
  if (body.action === 'ek-play') return playCards(room, i, body);
  if (body.action === 'ek-draw') return drawCard(room, i);
  throw Error('잘못된 요청입니다.');
}

// 시간 초과·나간 사람: 해제 위치는 무작위, 부탁은 무작위 카드, 버린 카드는 첫 장, 평소엔 뽑기
function auto(room) {
  if (room.phase !== 'play' || room.turn == null) return [];
  const i = room.turn, p = room.p[i];
  if (room.stage === 'defuse') return placeKitten(room, i, 'random');
  if (room.stage === 'favor') return giveFavor(room, i, p.hand[randomInt(p.hand.length)].k);
  if (room.stage === 'pickDiscard') return pickDiscard(room, i, room.discard.find(c => c.t !== 'kitten').k);
  if (room.stage === 'turn') return drawCard(room, i);
  return [];
}

function tick(room) {
  if (room.phase === 'play' && room.stage === 'nope' && room.pending && Date.now() >= room.pending.until) return resolve(room);
  return [];
}

function view(room, viewer) {
  const me = room.p.indexOf(viewer);
  const pd = room.pending;
  return {
    cur: room.cur, turn: room.turn, turnId: room.turnId, stage: room.stage, turnsLeft: room.turnsLeft || 1,
    pileCount: (room.pile || []).length, kittensLeft: room.kittensLeft || 0,
    discardTop: room.discard?.length ? room.discard[room.discard.length - 1] : null, discardCount: (room.discard || []).length,
    pending: pd ? { by: pd.by, kind: pd.kind, target: pd.target, want: pd.want, nopes: pd.nopes, until: pd.until, text: describe(room, pd), cards: pd.cards } : null,
    favor: room.favor, last: room.last, winners: room.winners || [], names: NAME,
    future: room.future && room.future.i === me ? room.future.cards : null,
    // 나만 아는 소식(뽑은 카드·뺏긴 카드)은 8초 동안만
    secret: [room.secretMsg, room.secretMsg2].filter(m => m && m.i === me && Date.now() - m.at < 8000).map(m => ({ text: m.text, id: m.id })),
    discardChoices: room.stage === 'pickDiscard' && room.cur === me ? room.discard.filter(c => c.t !== 'kitten') : null,
    hand: viewer.hand || [], hasNope: (viewer.hand || []).some(c => c.t === 'nope') && !viewer.out,
    players: room.p.map(p => ({ count: (p.hand || []).length, out: !!p.out })),
  };
}

module.exports = {
  id: 'exploding-kittens', name: '폭탄고양이', minPlayers: 2, maxPlayers: 5,
  turnActions: ['ek-play', 'ek-draw', 'ek-place', 'ek-pick'],
  start, act, auto, tick, view, reset,
  _test: { allCards, NAME, NOPE_MS, CATS },
};
