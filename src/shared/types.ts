export type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs';
export type Rank =
  | 'A'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '10'
  | 'J'
  | 'Q'
  | 'K';

export interface Card {
  suit: Suit;
  rank: Rank;
  hidden?: boolean;
}

export type HandOutcome =
  | 'pending'
  | 'blackjack'
  | 'win'
  | 'lose'
  | 'push'
  | 'bust'
  | 'surrender';

export interface PlayerHand {
  cards: Card[];
  bet: number;
  isDoubled: boolean;
  isStood: boolean;
  isBusted: boolean;
  isBlackjack: boolean;
  isSplitHand: boolean;
  isSurrendered?: boolean;
  outcome: HandOutcome;
  payout: number;
}

export interface SideBetResult {
  label: string;
  multiplier: number;
  payout: number;
  won: boolean;
}

export interface PlayerSideBets {
  perfectPairsBet: number;
  twentyOnePlusThreeBet: number;
  perfectPairsResult?: SideBetResult | null;
  twentyOnePlusThreeResult?: SideBetResult | null;
}

export interface PlayerStats {
  initialBalance: number;
  totalRebuys: number;
  handsPlayed: number;
  handsWon: number;
  blackjacks: number;
  sideBetWins: number;
  sideBetNet: number;
}

export interface PlayerSeat {
  id: string;
  name: string;
  seatIndex: number;
  balance: number;
  pendingBet: number;
  betConfirmed: boolean;
  sideBets: PlayerSideBets;
  insuranceBet: number;
  insuranceDecision: 'pending' | 'taken' | 'declined';
  insurancePayout?: number;
  lastMainBet: number;
  lastPerfectPairsBet: number;
  lastTwentyOnePlusThreeBet: number;
  hands: PlayerHand[];
  activeHandIndex: number;
  connected: boolean;
  isHost: boolean;
  stats: PlayerStats;
}

export type DealerRule = 'S17' | 'H17';

export interface RoomSettings {
  startingBalance: number;
  minBet: number;
  maxPlayers: number;
  deckCount: number;
  dealerRule?: DealerRule;
  allowSurrender?: boolean;
  allowInsurance?: boolean;
  allowSideBets?: boolean;
}

export type RoomPhase =
  | 'betting'
  | 'insurance'
  | 'player_turns'
  | 'dealer_turn'
  | 'settled';

export interface RoomState {
  code: string;
  settings: Required<RoomSettings>;
  phase: RoomPhase;
  roundNumber: number;
  players: PlayerSeat[];
  dealerCards: Card[];
  dealerTotal: number;
  dealerIsSoft: boolean;
  activePlayerId: string | null;
  shoeRemaining: number;
  shoeTotal: number;
  lastActionText: string;
}

export interface RoomPreview {
  code: string;
  settings: Required<RoomSettings>;
  playerCount: number;
  phase?: RoomPhase;
  players: Array<{ name: string; connected: boolean }>;
}

export type PlayerAction = 'hit' | 'stand' | 'double' | 'split' | 'surrender';

export type ClientMessage =
  | {
      type: 'room:create';
      playerId: string;
      playerName: string;
      settings: RoomSettings;
      customStartingBalance?: number;
    }
  | {
      type: 'room:join';
      code: string;
      playerId: string;
      playerName: string;
      customStartingBalance?: number;
    }
  | {
      type: 'room:preview';
      code: string;
    }
  | {
      type: 'room:leave';
      code: string;
      playerId: string;
    }
  | {
      type: 'bet:set';
      code: string;
      playerId: string;
      amount: number;
    }
  | {
      type: 'bet:side';
      code: string;
      playerId: string;
      perfectPairsBet: number;
      twentyOnePlusThreeBet: number;
    }
  | {
      type: 'bet:rebet';
      code: string;
      playerId: string;
    }
  | {
      type: 'bet:confirm';
      code: string;
      playerId: string;
    }
  | {
      type: 'round:deal';
      code: string;
      playerId: string;
    }
  | {
      type: 'insurance:decide';
      code: string;
      playerId: string;
      take: boolean;
    }
  | {
      type: 'insurance:skip';
      code: string;
      playerId: string;
    }
  | {
      type: 'turn:action';
      code: string;
      playerId: string;
      action: PlayerAction;
    }
  | {
      type: 'round:next';
      code: string;
      playerId: string;
    }
  | {
      type: 'player:rebuy';
      code: string;
      playerId: string;
      amount?: number;
    }
  | {
      type: 'room:update_balance';
      code: string;
      playerId: string;
      amount: number;
    };

export type ServerMessage =
  | {
      type: 'room:state';
      state: RoomState;
    }
  | {
      type: 'room:preview_result';
      preview: RoomPreview | null;
    }
  | {
      type: 'room:error';
      message: string;
    }
  | {
      type: 'room:left';
    };
