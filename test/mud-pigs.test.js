const assert = require('node:assert/strict');
const game = require('../games/mud-pigs');

for (const count of [2, 3, 4]) {
  const room = { p: Array.from({ length: count }, (_, i) => ({ name: String(i) })) };
  game.start(room);
  assert.equal(room.deck.length + count * 3, 42);
  assert.ok(room.p.every(p => p.hand.length === 3 && p.pigs.length === 3));
  const view = game.view(room, room.p[0]);
  assert.deepEqual(view.hand, room.p[0].hand);
  assert.ok(view.players.every(p => p.handCount === 3 && !Object.hasOwn(p, 'hand')));
}

const [a, b] = [{ name: '가' }, { name: '나' }];
const room = { p: [a, b] };
game.start(room);
room.turn = 0;
room.deck = ['mud', 'mud', 'mud', 'mud', 'mud'];
a.hand = ['mud', 'coat', 'mud'];
b.hand = ['splash', 'splash', 'coat'];
const play = (p, slot, target, pigIndex) => game.act(room, p, { action: 'pig-card', slot, target, pigIndex });
const discard = (p, slot) => game.act(room, p, { action: 'pig-discard', slot });

assert.throws(() => play(b, 0, 0, 0), /내 차례/);
assert.throws(() => play(a, 0, 1, 0), /내 깨끗한/);
assert.equal(a.hand.length, 3);
play(a, 0, 0, 0);
assert.equal(room.turn, 1);
assert.equal(a.pigs[0].muddy, true);
discard(b, 2);
play(a, 0, 0, 0);
assert.equal(a.pigs[0].coat, true);
play(b, 0, 0, 0);
assert.deepEqual(a.pigs[0], { muddy: true, coat: false });
play(a, 0, 0, 1);
play(b, 0, 0, 0);
assert.deepEqual(a.pigs[0], { muddy: false, coat: false });
assert.ok(room.deck.length > 0);
assert.equal(b.hand.length, 3);
play(a, 0, 0, 0);
discard(b, 0);
play(a, 0, 0, 2);
assert.equal(room.phase, 'finished');
assert.equal(room.winner, a.name);
assert.equal(room.turn, null);
game.start(room);
assert.ok(room.p.every(p => p.pigs.every(pig => !pig.muddy && !pig.coat)));
console.log('진흙 소동 카드 효과·덱 재사용·우승 테스트 통과');
