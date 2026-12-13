import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canDoubleHand,
  canSplitHand,
  createInitialHand,
  createShoe,
  dealerShouldHit,
  evaluateHand,
  resolveHandOutcome,
} from './blackjack';
import type { Card } from './types';

const card = (rank: Card['rank'], suit: Card['suit'] = 'spades'): Card => ({
  rank,
  suit,
});

test('createShoe builds exact 52 cards per deck without duplicates per deck', () => {
  const oneDeck = createShoe(1);
  assert.equal(oneDeck.length, 52);
  const keys = new Set(oneDeck.map((c) => `${c.suit}-${c.rank}`));
  assert.equal(keys.size, 52);

  const sixDecks = createShoe(6);
  assert.equal(sixDecks.length, 312);
});

test('evaluateHand handles soft and hard Aces properly', () => {
  const blackjack = evaluateHand([card('A'), card('K')]);
  assert.equal(blackjack.total, 21);
  assert.equal(blackjack.isSoft, true);
  assert.equal(blackjack.isBlackjack, true);
  assert.equal(blackjack.isBust, false);

  const soft18 = evaluateHand([card('A'), card('7')]);
  assert.equal(soft18.total, 18);
  assert.equal(soft18.isSoft, true);
  assert.equal(soft18.isBlackjack, false);

  const adjusted = evaluateHand([card('A'), card('7'), card('9')]);
  assert.equal(adjusted.total, 17);
  assert.equal(adjusted.isSoft, false);
  assert.equal(adjusted.isBust, false);

  const multiAce = evaluateHand([card('A'), card('A', 'hearts'), card('9')]);
  assert.equal(multiAce.total, 21);
  assert.equal(multiAce.isSoft, true);
  assert.equal(multiAce.isBlackjack, false);

  const splitTwentyOne = evaluateHand([card('A'), card('Q')], true);
  assert.equal(splitTwentyOne.total, 21);
  assert.equal(splitTwentyOne.isBlackjack, false);
});

test('evaluateHand ignores hidden dealer hole card', () => {
  const dealerVisible = evaluateHand([
    card('10'),
    { suit: 'hearts', rank: 'A', hidden: true },
  ]);
  assert.equal(dealerVisible.total, 10);
  assert.equal(dealerVisible.isBlackjack, false);
});

test('canDoubleHand and canSplitHand enforce balance and card constraints', () => {
  const pairHand = createInitialHand(50, [card('8'), card('8', 'hearts')]);
  assert.equal(canDoubleHand(pairHand, 50), true);
  assert.equal(canDoubleHand(pairHand, 40), false);
  assert.equal(canSplitHand([pairHand], 0, 50), true);
  assert.equal(canSplitHand([pairHand], 0, 25), false);

  const facePair = createInitialHand(50, [card('K'), card('Q', 'diamonds')]);
  assert.equal(canSplitHand([facePair], 0, 100), true);

  const nonPair = createInitialHand(50, [card('9'), card('8')]);
  assert.equal(canSplitHand([nonPair], 0, 100), false);
});

test('dealerShouldHit follows standard stand-on-17 rule', () => {
  assert.equal(dealerShouldHit([card('10'), card('6')]), true);
  assert.equal(dealerShouldHit([card('10'), card('7')]), false);
  assert.equal(dealerShouldHit([card('A'), card('6')]), false);
});

test('resolveHandOutcome computes 3:2 blackjack, win, push, loss, and bust payouts', () => {
  const bjHand = createInitialHand(100, [card('A'), card('K')]);
  assert.deepEqual(resolveHandOutcome(bjHand, 20, false), {
    outcome: 'blackjack',
    payout: 250,
  });
  assert.deepEqual(resolveHandOutcome(bjHand, 21, true), {
    outcome: 'push',
    payout: 100,
  });

  const winHand = createInitialHand(100, [card('10'), card('9')]);
  assert.deepEqual(resolveHandOutcome(winHand, 18, false), {
    outcome: 'win',
    payout: 200,
  });
  assert.deepEqual(resolveHandOutcome(winHand, 22, false), {
    outcome: 'win',
    payout: 200,
  });
  assert.deepEqual(resolveHandOutcome(winHand, 19, false), {
    outcome: 'push',
    payout: 100,
  });
  assert.deepEqual(resolveHandOutcome(winHand, 20, false), {
    outcome: 'lose',
    payout: 0,
  });

  const bustHand = createInitialHand(100, [card('10'), card('8'), card('6')]);
  assert.deepEqual(resolveHandOutcome(bustHand, 25, false), {
    outcome: 'bust',
    payout: 0,
  });
});
