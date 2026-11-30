const { randomInt } = require('node:crypto');
const ROUNDS = 4;
const sum = cards => cards.reduce((total, card) => total + card, 0);

function reset(room) {
  Object.assign(room, { round: 0, turn: null, deck: [], winners: [], lastMove: null });
  for (const p of room.p) Object.assign(p, { cards: [], bank: 0, locked: false, status: 'waiting', total: 0, points: 0 });
}

function start(room) {
  if (room.phase !== 'end') reset(room);
  room.round++;
  room.deck = Array.from({ length: 45 }, (_, i) => i % 9 + 1);
  for (let i = room.deck.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [room.deck[i], room.deck[j]] = [room.deck[j], room.deck[i]];
  }
  for (const p of room.p) Object.assign(p, { cards: [], bank: 0, locked: false, status: 'active', points: 0 });
  room.phase = 'play';
  room.turn = (room.round - 1) % room.p.length;
  room.turnId = (room.turnId || 0) + 1;
  room.lastMove = null;
  return '플립 · ' + room.round + '라운드 시작';
}

function finish(room) {
  for (const p of room.p) {
    if (p.status === 'active') p.status = 'stopped';
    p.points = p.bank + (p.status === 'bust' ? 0 : sum(p.cards));
    p.total += p.points;
  }
  room.phase = room.round === ROUNDS ? 'finished' : 'end';
  room.turn = null;
  if (room.phase === 'end') return ['라운드 종료'];
  const high = Math.max(...room.p.map(p => p.total));
  room.winners = room.p.filter(p => p.total === high).map(p => p.name);
  return ['게임 종료 · ' + room.winners.join(', ')];
}

function act(room, p, { action }, force = false) {
  if (room.phase !== 'play' || room.p[room.turn] !== p) throw Error('내 차례가 아닙니다.');
  if (action === 'stack-draw') {
    const card = room.deck.pop();
    if (p.cards.includes(card)) {
      p.status = 'bust';
      room.lastMove = p.name + '님이 ' + card + ' 중복으로 이번 라운드를 마쳤어요.';
    } else {
      p.cards.push(card);
      room.lastMove = p.name + '님이 ' + card + '을 뽑았어요.';
    }
  } else if (action === 'stack-lock') {
    if (p.locked || !p.cards.length) throw Error('지금 보관할 수 없습니다.');
    p.bank = sum(p.cards);
    p.cards = [];
    p.locked = true;
    room.lastMove = p.name + '님이 ' + p.bank + '점을 금고에 넣었어요.';
  } else if (action === 'stack-stop') {
    if (!force && !p.cards.length && !p.locked) throw Error('먼저 카드를 한 장 뽑아 주세요.');
    p.status = 'stopped';
    room.lastMove = p.name + '님이 ' + (p.bank + sum(p.cards)) + '점으로 멈췄어요.';
  } else {
    throw Error('잘못된 요청입니다.');
  }
  room.turnId++;
  if (!room.deck.length || room.p.every(q => q.status !== 'active')) return finish(room);
  do { room.turn = (room.turn + 1) % room.p.length; }
  while (room.p[room.turn].status !== 'active');
  return [];
}

function view(room) {
  return {
    round: room.round, rounds: ROUNDS, turn: room.turn, turnId: room.turnId,
    remaining: room.deck?.length ?? 0, lastMove: room.lastMove ?? null, winners: room.winners ?? [],
    players: room.p.map(p => ({
      cards: p.cards ?? [], bank: p.bank ?? 0, locked: p.locked ?? false,
      status: p.status ?? 'waiting', total: p.total ?? 0, points: p.points ?? 0,
    })),
  };
}

// 시간 초과·나간 사람 차례: 지금 점수로 멈추기
function auto(room) {
  return act(room, room.p[room.turn], { action: 'stack-stop' }, true);
}

module.exports = {
  id: 'number-stack', name: '플립', minPlayers: 2, maxPlayers: 5,
  turnActions: ['stack-draw', 'stack-lock', 'stack-stop'],
  start, act, auto, view, reset,
};
