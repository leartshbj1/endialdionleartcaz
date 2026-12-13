import test from 'node:test';
import assert from 'node:assert/strict';
import { BlackjackRoomManager, dispatchRoomMessage } from './roomManager';

test('3 friends can create a room, join by code, bet with side bets, and play a round', () => {
  const manager = new BlackjackRoomManager(() => 0.4);
  const created = manager.createRoom({
    playerId: 'p1',
    playerName: 'Leart',
    settings: {
      startingBalance: 2000,
      minBet: 50,
      maxPlayers: 3,
      deckCount: 6,
      dealerRule: 'S17',
      allowSideBets: true,
      allowInsurance: true,
      allowSurrender: true,
    },
  });

  assert.equal(created.players.length, 1);
  assert.equal(created.players[0].balance, 2000);

  const joined2 = manager.joinRoom({
    code: created.code,
    playerId: 'p2',
    playerName: 'Endi',
  });
  assert.equal(joined2.players.length, 2);

  const joined3 = manager.joinRoom({
    code: created.code,
    playerId: 'p3',
    playerName: 'Aldion',
    customStartingBalance: 1500,
  });
  assert.equal(joined3.players.length, 3);
  assert.equal(joined3.players[2].balance, 1500);

  // Room is now full for a 4th player
  assert.throws(() => {
    manager.joinRoom({ code: created.code, playerId: 'p4', playerName: 'Extra' });
  });

  // Place main bets + side bets and confirm all 3
  manager.setBet(created.code, 'p1', 100);
  manager.setSideBets(created.code, 'p1', 25, 25);
  manager.setBet(created.code, 'p2', 100);
  manager.setBet(created.code, 'p3', 100);
  manager.confirmBet(created.code, 'p1');
  manager.confirmBet(created.code, 'p2');
  let afterDeal = manager.confirmBet(created.code, 'p3');

  // If dealer showed Ace, resolve insurance for all pending players
  if (afterDeal.phase === 'insurance') {
    for (const p of afterDeal.players) {
      if (p.insuranceDecision === 'pending') {
        afterDeal = manager.decideInsurance(created.code, p.id, false);
      }
    }
  }

  // Either in player_turns or settled if dealer/players had immediate blackjack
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

  // Rebet restores previous main bet and side bets cleanly
  const rebetState = manager.rebet(created.code, 'p1');
  assert.equal(rebetState.players[0].pendingBet, 100);
  assert.equal(rebetState.players[0].sideBets.perfectPairsBet, 25);
  assert.equal(rebetState.players[0].sideBets.twentyOnePlusThreeBet, 25);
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

test('dispatchRoomMessage handles preview, side bets, and surrender cleanly', () => {
  const manager = new BlackjackRoomManager(() => 0.25);
  const created = dispatchRoomMessage(manager, {
    type: 'room:create',
    playerId: 'p1',
    playerName: 'Leart',
    settings: {
      startingBalance: 1000,
      minBet: 25,
      maxPlayers: 3,
      deckCount: 6,
      allowSurrender: true,
    },
  });
  assert.equal(created.kind, 'state');
  const code = created.state.code;

  const preview = dispatchRoomMessage(manager, {
    type: 'room:preview',
    code,
  });
  assert.equal(preview.kind, 'preview');
  assert.equal(preview.preview?.playerCount, 1);
  assert.equal(preview.preview?.players[0].name, 'Leart');

  dispatchRoomMessage(manager, {
    type: 'bet:set',
    code,
    playerId: 'p1',
    amount: 100,
  });
  dispatchRoomMessage(manager, {
    type: 'bet:side',
    code,
    playerId: 'p1',
    perfectPairsBet: 20,
    twentyOnePlusThreeBet: 20,
  });
  const dealt = dispatchRoomMessage(manager, {
    type: 'bet:confirm',
    code,
    playerId: 'p1',
  });
  assert.equal(dealt.kind, 'state');

  let state = dealt.state;
  if (state.phase === 'insurance') {
    const res = dispatchRoomMessage(manager, {
      type: 'insurance:decide',
      code,
      playerId: 'p1',
      take: false,
    });
    if (res.kind === 'state') state = res.state;
  }

  if (state.phase === 'player_turns') {
    const surrendered = dispatchRoomMessage(manager, {
      type: 'turn:action',
      code,
      playerId: 'p1',
      action: 'surrender',
    });
    assert.equal(surrendered.kind, 'state');
    assert.equal(surrendered.state.phase, 'settled');
    assert.equal(surrendered.state.players[0].hands[0].outcome, 'surrender');
    assert.equal(surrendered.state.players[0].hands[0].payout, 50);
  }
});
