const assert = require('node:assert/strict');
const game = require('../games/number-stack');

const a = { name: '가' };
const b = { name: '나' };
const room = { p: [a, b], phase: 'lobby' };
const action = (p, name) => game.act(room, p, { action: 'stack-' + name });

game.start(room);
assert.equal(room.deck.length, 45);
for (let n = 1; n <= 9; n++) assert.equal(room.deck.filter(card => card === n).length, 5);
assert.equal(room.turn, 0);
assert.throws(() => action(b, 'draw'), /내 차례/);
assert.throws(() => action(a, 'lock'), /지금 보관/);
assert.throws(() => action(a, 'stop'), /먼저 카드/);
room.deck = [9, 4, 4, 8, 3];
action(a, 'draw');
action(b, 'draw');
action(a, 'lock');
assert.equal(a.bank, 3);
assert.deepEqual(a.cards, []);
action(b, 'stop');
action(a, 'draw');
assert.throws(() => action(a, 'lock'), /지금 보관/);
action(a, 'draw');
assert.equal(a.status, 'bust');
assert.equal(room.phase, 'end');
assert.deepEqual(room.p.map(p => p.total), [3, 8]);

for (let round = 2; round <= 4; round++) {
  game.start(room);
  assert.equal(room.turn, (round - 1) % 2);
  assert.ok(room.p.every(p => !p.locked && p.bank === 0 && p.cards.length === 0));
  room.deck = round === 2 ? [5, 1] : [1, 1];
  action(room.p[room.turn], 'draw');
  action(room.p[room.turn], 'draw');
  assert.equal(room.phase, round === 4 ? 'finished' : 'end');
}
assert.deepEqual(room.p.map(p => p.total), [10, 11]);
assert.deepEqual(game.view(room).winners, ['나']);

game.start(room);
assert.equal(room.round, 1);
assert.ok(room.p.every(p => p.total === 0));
console.log('플립 중복·금고 점수·덱 소진·4라운드 정산·재시작 통과');
