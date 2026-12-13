import type {
  Card,
  DealerRule,
  HandOutcome,
  PlayerHand,
  Rank,
  SideBetResult,
  Suit,
} from './types';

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

function rankSequenceValue(rank: Rank): number {
  if (rank === 'A') return 1;
  if (rank === 'J') return 11;
  if (rank === 'Q') return 12;
  if (rank === 'K') return 13;
  return Number(rank);
}

function isRedSuit(suit: Suit): boolean {
  return suit === 'hearts' || suit === 'diamonds';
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
    !hand.isSurrendered &&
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
  if (
    !hand ||
    hand.cards.length !== 2 ||
    hand.isStood ||
    hand.isBusted ||
    hand.isSurrendered
  ) {
    return false;
  }
  const firstVal = cardPointValue(hand.cards[0].rank);
  const secondVal = cardPointValue(hand.cards[1].rank);
  return firstVal === secondVal && playerBalance >= hand.bet;
}

export function canSurrenderHand(
  hand: PlayerHand,
  handsCount: number,
  allowSurrender = true
): boolean {
  if (!allowSurrender) return false;
  return (
    handsCount === 1 &&
    !hand.isSplitHand &&
    !hand.isStood &&
    !hand.isBusted &&
    !hand.isBlackjack &&
    !hand.isSurrendered &&
    !hand.isDoubled &&
    hand.cards.length === 2
  );
}

export function dealerShouldHit(
  dealerCards: Card[],
  dealerRule: DealerRule = 'S17'
): boolean {
  const { total, isSoft } = evaluateHand(dealerCards);
  if (total < 17) return true;
  if (dealerRule === 'H17' && total === 17 && isSoft) return true;
  return false;
}

export function resolveHandOutcome(
  hand: PlayerHand,
  dealerTotal: number,
  dealerBlackjack: boolean
): { outcome: HandOutcome; payout: number } {
  if (hand.isSurrendered) {
    return { outcome: 'surrender', payout: Math.floor(hand.bet / 2) };
  }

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

export function evaluatePerfectPairs(
  cards: Card[],
  bet: number
): SideBetResult {
  if (bet <= 0 || cards.length < 2) {
    return { label: 'Aucune paire', multiplier: 0, payout: 0, won: false };
  }
  const [c1, c2] = cards;
  if (c1.rank !== c2.rank) {
    return { label: 'Pas de paire', multiplier: 0, payout: 0, won: false };
  }
  if (c1.suit === c2.suit) {
    return {
      label: 'Paire Parfaite (25:1)',
      multiplier: 25,
      payout: bet * 26,
      won: true,
    };
  }
  if (isRedSuit(c1.suit) === isRedSuit(c2.suit)) {
    return {
      label: 'Paire Colorée (12:1)',
      multiplier: 12,
      payout: bet * 13,
      won: true,
    };
  }
  return {
    label: 'Paire Mixte (6:1)',
    multiplier: 6,
    payout: bet * 7,
    won: true,
  };
}

function isThreeCardStraight(ranks: Rank[]): boolean {
  const lowAce = ranks.map(rankSequenceValue).sort((a, b) => a - b);
  const lowValid = lowAce[1] === lowAce[0] + 1 && lowAce[2] === lowAce[1] + 1;
  if (lowValid) return true;

  const highAce = ranks
    .map((r) => (r === 'A' ? 14 : rankSequenceValue(r)))
    .sort((a, b) => a - b);
  return highAce[1] === highAce[0] + 1 && highAce[2] === highAce[1] + 1;
}

export function evaluateTwentyOnePlusThree(
  playerCards: Card[],
  dealerUpCard: Card | undefined,
  bet: number
): SideBetResult {
  if (bet <= 0 || playerCards.length < 2 || !dealerUpCard) {
    return { label: 'Manqué', multiplier: 0, payout: 0, won: false };
  }

  const three = [playerCards[0], playerCards[1], dealerUpCard];
  const allSameSuit =
    three[0].suit === three[1].suit && three[1].suit === three[2].suit;
  const allSameRank =
    three[0].rank === three[1].rank && three[1].rank === three[2].rank;
  const isStraight = isThreeCardStraight(three.map((c) => c.rank));

  if (allSameRank && allSameSuit) {
    return {
      label: 'Brelan Assorti (100:1)',
      multiplier: 100,
      payout: bet * 101,
      won: true,
    };
  }
  if (isStraight && allSameSuit) {
    return {
      label: 'Quinte Flush (40:1)',
      multiplier: 40,
      payout: bet * 41,
      won: true,
    };
  }
  if (allSameRank) {
    return {
      label: 'Brelan (30:1)',
      multiplier: 30,
      payout: bet * 31,
      won: true,
    };
  }
  if (isStraight) {
    return {
      label: 'Suite (10:1)',
      multiplier: 10,
      payout: bet * 11,
      won: true,
    };
  }
  if (allSameSuit) {
    return {
      label: 'Couleur (5:1)',
      multiplier: 5,
      payout: bet * 6,
      won: true,
    };
  }

  return { label: 'Manqué', multiplier: 0, payout: 0, won: false };
}

export function createInitialHand(
  bet: number,
  cards: Card[],
  isSplitHand = false
): PlayerHand {
  const evaluation = evaluateHand(cards, isSplitHand);
  return {
    cards,
    bet,
    isDoubled: false,
    isStood: evaluation.isBlackjack,
    isBusted: evaluation.isBust,
    isBlackjack: evaluation.isBlackjack,
    isSplitHand,
    isSurrendered: false,
    outcome: 'pending',
    payout: 0,
  };
}
