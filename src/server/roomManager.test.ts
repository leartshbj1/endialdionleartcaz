import test from 'node:test';
import assert from 'node:assert/strict';
import { BlackjackRoomManager } from './roomManager';

test('3 friends can create a room, join by code, bet, and play a synchronized round', () => {
  const manager = new BlackjackRoomManager(() => 0.4);
  const created = manager.createRoom({
    playerId: 'p1',
    playerName: 'Leart',
    settings: { startingBalance: 2000, minBet: 50, maxPlayers: 3, deckCount: 6 },
  });

  assert.equal(created.players.length, 1);
  assert.equal(created.players[0].balance, 2000);

  const joined2 = manager.joinRoom({
    code: created.code,
    playerId: 'p2',
    playerName: 'Amine',
  });
  assert.equal(joined2.players.length, 2);

  const joined3 = manager.joinRoom({
    code: created.code,
    playerId: 'p3',
    playerName: 'Sami',
    customStartingBalance: 1500,
  });
  assert.equal(joined3.players.length, 3);
  assert.equal(joined3.players[2].balance, 1500);

  // Room is now full for a 4th player
  assert.throws(() => {
    manager.joinRoom({ code: created.code, playerId: 'p4', playerName: 'Extra' });
  });

  // Place bets and confirm all 3
  manager.setBet(created.code, 'p1', 100);
  manager.setBet(created.code, 'p2', 100);
  manager.setBet(created.code, 'p3', 100);
  manager.confirmBet(created.code, 'p1');
  manager.confirmBet(created.code, 'p2');
  const afterDeal = manager.confirmBet(created.code, 'p3');

  // Either in player_turns or already settled if dealer/players had immediate blackjack
  assert.ok(afterDeal.phase === 'player_turns' || afterDeal.phase === 'settled');
  assert.equal(afterDeal.dealerCards.length >= 2, true);

  if (afterDeal.phase === 'player_turns') {
    assert.equal(afterDeal.dealerCards[1].hidden, true);
    let current = afterDeal;
    while (current.phase === 'player_turns' && current.activePlayerId) {
      current = manager.performAction(created.code, current.activePlayerId, 'stand');
    }
    assert.equal(current.phase, 'settled');
    assert.equal(current.dealerCards[1].hidden, undefined);
  }

  const next = manager.nextRound(created.code, 'p1');
  assert.equal(next.phase, 'betting');
  assert.equal(next.roundNumber, 2);
});

test('reconnecting player keeps existing seat and balance', () => {
  const manager = new BlackjackRoomManager();
  const room = manager.createRoom({
    playerId: 'host-1',
    playerName: 'Hote',
    settings: { startingBalance: 1000, minBet: 25, maxPlayers: 3, deckCount: 6 },
  });
  manager.updateStartingBalance(room.code, 'host-1', 3500);
  manager.markDisconnected(room.code, 'host-1');
  const rejoined = manager.joinRoom({
    code: room.code,
    playerId: 'host-1',
    playerName: 'Hote',
  });
  assert.equal(rejoined.players.length, 1);
  assert.equal(rejoined.players[0].balance, 3500);
  assert.equal(rejoined.players[0].connected, true);
});
