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
  | 'bust';

export interface PlayerHand {
  cards: Card[];
  bet: number;
  isDoubled: boolean;
  isStood: boolean;
  isBusted: boolean;
  isBlackjack: boolean;
  isSplitHand: boolean;
  outcome: HandOutcome;
  payout: number;
}

export interface PlayerSeat {
  id: string;
  name: string;
  seatIndex: number;
  balance: number;
  pendingBet: number;
  betConfirmed: boolean;
  hands: PlayerHand[];
  activeHandIndex: number;
  connected: boolean;
  isHost: boolean;
}

export interface RoomSettings {
  startingBalance: number;
  minBet: number;
  maxPlayers: number;
  deckCount: number;
}

export type RoomPhase = 'betting' | 'player_turns' | 'dealer_turn' | 'settled';

export interface RoomState {
  code: string;
  settings: RoomSettings;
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
      type: 'turn:action';
      code: string;
      playerId: string;
      action: 'hit' | 'stand' | 'double' | 'split';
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
      type: 'room:error';
      message: string;
    }
  | {
      type: 'room:left';
    };
