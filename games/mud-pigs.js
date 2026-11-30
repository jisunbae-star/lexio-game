const { randomInt } = require('node:crypto');

const PIGS = 3;

function shuffle(cards) {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

function reset(room) {
  Object.assign(room, { round: 0, turn: null, deck: [], discard: [], winner: null, lastMove: null });
  room.p.forEach(p => {
    p.pigs = Array.from({ length: PIGS }, () => ({ muddy: false, coat: false }));
    p.hand = [];
  });
}

function start(room) {
  reset(room);
  room.deck = shuffle([
    ...Array(18).fill('mud'), ...Array(12).fill('splash'), ...Array(12).fill('coat'),
  ]);
  for (const p of room.p) p.hand = room.deck.splice(-3);
  room.phase = 'play';
  room.round = 1;
  room.turn = randomInt(room.p.length);
  room.turnId = (room.turnId || 0) + 1;
  return '깨돼더돼 시작 · ' + room.p[room.turn].name + '님 차례';
}

function act(room, player, body) {
  if (room.phase !== 'play' || room.p[room.turn] !== player) throw Error('내 차례가 아닙니다.');
  if (body.action !== 'pig-card' && body.action !== 'pig-discard') throw Error('잘못된 요청입니다.');
  const { slot, target, pigIndex } = body;
  if (!Number.isInteger(slot) || slot < 0 || slot >= player.hand.length) throw Error('손패를 골라 주세요.');
  const card = player.hand[slot];
  let text = player.name + '님이 카드 1장을 버렸어요.';
  if (body.action === 'pig-card') {
    const owner = Number.isInteger(target) && target >= 0 && room.p[target];
    const pig = owner && Number.isInteger(pigIndex) && pigIndex >= 0 && owner.pigs[pigIndex];
    if (!pig) throw Error('돼지를 골라 주세요.');
    if (card === 'mud') {
      if (owner !== player || pig.muddy) throw Error('내 깨끗한 돼지를 골라 주세요.');
      pig.muddy = true;
      text = player.name + '님이 자기 돼지 ' + (pigIndex + 1) + '에 진흙을 묻혔어요.';
    } else if (card === 'splash') {
      if (owner === player || !pig.muddy) throw Error('상대의 진흙 돼지를 골라 주세요.');
      if (pig.coat) {
        pig.coat = false;
        text = owner.name + '님의 우비가 물장난을 한 번 막았어요.';
      } else {
        pig.muddy = false;
        text = player.name + '님이 ' + owner.name + '님의 돼지 ' + (pigIndex + 1) + '를 씻겼어요.';
      }
    } else {
      if (owner !== player || !pig.muddy || pig.coat) throw Error('내 우비 없는 진흙 돼지를 골라 주세요.');
      pig.coat = true;
      text = player.name + '님이 자기 돼지 ' + (pigIndex + 1) + '에 우비를 입혔어요.';
    }
  }
  player.hand.splice(slot, 1);
  room.discard.push(card);
  room.lastMove = text;
  room.turnId++;
  if (player.pigs.every(p => p.muddy)) {
    room.winner = player.name;
    room.phase = 'finished';
    room.turn = null;
    return [player.name + '님이 깨돼더돼에서 이겼어요!'];
  }
  if (!room.deck.length) {
    room.deck = shuffle(room.discard);
    room.discard = [];
  }
  player.hand.push(room.deck.pop());
  room.turn = (room.turn + 1) % room.p.length;
  return [];
}

function view(room, viewer) {
  return {
    round: room.round, rounds: 1, turn: room.turn, turnId: room.turnId,
    winner: room.winner ?? null, lastMove: room.lastMove ?? null,
    hand: viewer.hand ?? [],
    players: room.p.map(p => ({ pigs: p.pigs ?? [], handCount: p.hand?.length ?? 0 })),
  };
}

// 시간 초과·나간 사람 차례: 첫 번째 카드 버리고 뽑기
function auto(room) {
  return act(room, room.p[room.turn], { action: 'pig-discard', slot: 0 });
}

module.exports = {
  id: 'mud-pigs', name: '깨돼더돼', minPlayers: 2, maxPlayers: 4,
  turnActions: ['pig-card', 'pig-discard'],
  start, act, auto, reset, view,
};
