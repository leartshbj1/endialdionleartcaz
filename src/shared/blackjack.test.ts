import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canDoubleHand,
  canSplitHand,
  canSurrenderHand,
  createInitialHand,
  createShoe,
  dealerShouldHit,
  evaluateHand,
  evaluatePerfectPairs,
  evaluateTwentyOnePlusThree,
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

test('canDoubleHand, canSplitHand, and canSurrenderHand enforce constraints', () => {
  const pairHand = createInitialHand(50, [card('8'), card('8', 'hearts')]);
  assert.equal(canDoubleHand(pairHand, 50), true);
  assert.equal(canDoubleHand(pairHand, 40), false);
  assert.equal(canSplitHand([pairHand], 0, 50), true);
  assert.equal(canSplitHand([pairHand], 0, 25), false);
  assert.equal(canSurrenderHand(pairHand, 1, true), true);
  assert.equal(canSurrenderHand(pairHand, 1, false), false);
  assert.equal(canSurrenderHand(pairHand, 2, true), false);

  const facePair = createInitialHand(50, [card('K'), card('Q', 'diamonds')]);
  assert.equal(canSplitHand([facePair], 0, 100), true);

  const nonPair = createInitialHand(50, [card('9'), card('8')]);
  assert.equal(canSplitHand([nonPair], 0, 100), false);
});

test('dealerShouldHit handles S17 and H17 rules accurately', () => {
  assert.equal(dealerShouldHit([card('10'), card('6')], 'S17'), true);
  assert.equal(dealerShouldHit([card('10'), card('7')], 'S17'), false);
  assert.equal(dealerShouldHit([card('A'), card('6')], 'S17'), false);
  assert.equal(dealerShouldHit([card('A'), card('6')], 'H17'), true);
  assert.equal(dealerShouldHit([card('10'), card('7')], 'H17'), false);
});

test('evaluatePerfectPairs scores 25:1, 12:1, 6:1, and misses', () => {
  const perfect = evaluatePerfectPairs(
    [card('Q', 'hearts'), card('Q', 'hearts')],
    10
  );
  assert.equal(perfect.won, true);
  assert.equal(perfect.multiplier, 25);
  assert.equal(perfect.payout, 260);

  const colored = evaluatePerfectPairs(
    [card('J', 'hearts'), card('J', 'diamonds')],
    10
  );
  assert.equal(colored.won, true);
  assert.equal(colored.multiplier, 12);
  assert.equal(colored.payout, 130);

  const mixed = evaluatePerfectPairs(
    [card('8', 'spades'), card('8', 'hearts')],
    10
  );
  assert.equal(mixed.won, true);
  assert.equal(mixed.multiplier, 6);
  assert.equal(mixed.payout, 70);

  const miss = evaluatePerfectPairs(
    [card('8', 'spades'), card('9', 'spades')],
    10
  );
  assert.equal(miss.won, false);
  assert.equal(miss.payout, 0);
});

test('evaluateTwentyOnePlusThree scores all 5 poker hands and misses', () => {
  assert.equal(
    evaluateTwentyOnePlusThree(
      [card('7', 'clubs'), card('7', 'clubs')],
      card('7', 'clubs'),
      10
    ).multiplier,
    100
  );

  assert.equal(
    evaluateTwentyOnePlusThree(
      [card('Q', 'hearts'), card('K', 'hearts')],
      card('A', 'hearts'),
      10
    ).multiplier,
    40
  );

  assert.equal(
    evaluateTwentyOnePlusThree(
      [card('9', 'hearts'), card('9', 'spades')],
      card('9', 'diamonds'),
      10
    ).multiplier,
    30
  );

  assert.equal(
    evaluateTwentyOnePlusThree(
      [card('2', 'hearts'), card('3', 'spades')],
      card('A', 'diamonds'),
      10
    ).multiplier,
    10
  );

  assert.equal(
    evaluateTwentyOnePlusThree(
      [card('2', 'clubs'), card('9', 'clubs')],
      card('K', 'clubs'),
      10
    ).multiplier,
    5
  );

  // K-A-2 wrap-around is NOT a valid straight
  assert.equal(
    evaluateTwentyOnePlusThree(
      [card('K', 'clubs'), card('A', 'hearts')],
      card('2', 'spades'),
      10
    ).won,
    false
  );
});

test('resolveHandOutcome computes 3:2 blackjack, win, push, loss, bust, and surrender', () => {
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

  const surrenderHand = createInitialHand(100, [card('10'), card('6')]);
  surrenderHand.isSurrendered = true;
  assert.deepEqual(resolveHandOutcome(surrenderHand, 20, false), {
    outcome: 'surrender',
    payout: 50,
  });
});
