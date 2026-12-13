import type { Card, HandOutcome, PlayerHand, Rank, Suit } from './types';

const SUITS: Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];
const RANKS: Rank[] = [
  'A',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  'J',
  'Q',
  'K',
];

export function cardPointValue(rank: Rank): number {
  if (rank === 'A') return 11;
  if (rank === 'K' || rank === 'Q' || rank === 'J' || rank === '10') return 10;
  return Number(rank);
}

export function createShoe(deckCount: number, rng: () => number = Math.random): Card[] {
  const safeDeckCount = Math.max(1, Math.min(8, Math.floor(deckCount)));
  const cards: Card[] = [];

  for (let d = 0; d < safeDeckCount; d++) {
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        cards.push({ suit, rank });
      }
    }
  }

  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = cards[i];
    cards[i] = cards[j];
    cards[j] = tmp;
  }

  return cards;
}

export interface HandEvaluation {
  total: number;
  isSoft: boolean;
  isBlackjack: boolean;
  isBust: boolean;
}

export function evaluateHand(cards: Card[], isSplitHand = false): HandEvaluation {
  const visibleCards = cards.filter((c) => !c.hidden);
  let total = 0;
  let acesAsEleven = 0;

  for (const card of visibleCards) {
    if (card.rank === 'A') {
      total += 11;
      acesAsEleven += 1;
    } else {
      total += cardPointValue(card.rank);
    }
  }

  while (total > 21 && acesAsEleven > 0) {
    total -= 10;
    acesAsEleven -= 1;
  }

  const isBlackjack =
    !isSplitHand && visibleCards.length === 2 && total === 21;

  return {
    total,
    isSoft: acesAsEleven > 0,
    isBlackjack,
    isBust: total > 21,
  };
}

export function canDoubleHand(hand: PlayerHand, playerBalance: number): boolean {
  return (
    !hand.isStood &&
    !hand.isBusted &&
    !hand.isBlackjack &&
    !hand.isDoubled &&
    hand.cards.length === 2 &&
    playerBalance >= hand.bet
  );
}

export function canSplitHand(
  hands: PlayerHand[],
  activeHandIndex: number,
  playerBalance: number
): boolean {
  if (hands.length !== 1 || activeHandIndex !== 0) return false;
  const hand = hands[0];
  if (!hand || hand.cards.length !== 2 || hand.isStood || hand.isBusted) {
    return false;
  }
  const firstVal = cardPointValue(hand.cards[0].rank);
  const secondVal = cardPointValue(hand.cards[1].rank);
  return firstVal === secondVal && playerBalance >= hand.bet;
}

export function dealerShouldHit(dealerCards: Card[]): boolean {
  const { total } = evaluateHand(dealerCards);
  return total < 17;
}

export function resolveHandOutcome(
  hand: PlayerHand,
  dealerTotal: number,
  dealerBlackjack: boolean
): { outcome: HandOutcome; payout: number } {
  const evalResult = evaluateHand(hand.cards, hand.isSplitHand);

  if (evalResult.isBust || hand.isBusted) {
    return { outcome: 'bust', payout: 0 };
  }

  if (evalResult.isBlackjack) {
    if (dealerBlackjack) {
      return { outcome: 'push', payout: hand.bet };
    }
    return { outcome: 'blackjack', payout: Math.floor(hand.bet * 2.5) };
  }

  if (dealerBlackjack) {
    return { outcome: 'lose', payout: 0 };
  }

  if (dealerTotal > 21) {
    return { outcome: 'win', payout: hand.bet * 2 };
  }

  if (evalResult.total > dealerTotal) {
    return { outcome: 'win', payout: hand.bet * 2 };
  }

  if (evalResult.total === dealerTotal) {
    return { outcome: 'push', payout: hand.bet };
  }

  return { outcome: 'lose', payout: 0 };
}

export function createInitialHand(bet: number, cards: Card[], isSplitHand = false): PlayerHand {
  const evaluation = evaluateHand(cards, isSplitHand);
  return {
    cards,
    bet,
    isDoubled: false,
    isStood: evaluation.isBlackjack,
    isBusted: evaluation.isBust,
    isBlackjack: evaluation.isBlackjack,
    isSplitHand,
    outcome: 'pending',
    payout: 0,
  };
}
