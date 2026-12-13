import {
  canDoubleHand,
  canSplitHand,
  createInitialHand,
  createShoe,
  dealerShouldHit,
  evaluateHand,
  resolveHandOutcome,
} from '../shared/blackjack';
import type {
  Card,
  PlayerHand,
  PlayerSeat,
  RoomPhase,
  RoomSettings,
  RoomState,
} from '../shared/types';

interface InternalRoom {
  code: string;
  settings: RoomSettings;
  phase: RoomPhase;
  roundNumber: number;
  players: PlayerSeat[];
  dealerCards: Card[];
  shoe: Card[];
  shoeTotal: number;
  activePlayerId: string | null;
  lastActionText: string;
  updatedAt: number;
}

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function sanitizeName(raw: string): string {
  const cleaned = String(raw || '')
    .replace(/[\r\n\t<>]/g, ' ')
    .trim()
    .slice(0, 20);
  return cleaned || 'Joueur';
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

function generateRoomCode(existing: Map<string, InternalRoom>): string {
  for (let attempt = 0; attempt < 25; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
    if (!existing.has(code)) return code;
  }
  return `S21${Date.now().toString(36).toUpperCase().slice(-3)}`;
}

export class BlackjackRoomManager {
  private rooms = new Map<string, InternalRoom>();
  private rng: () => number;

  constructor(rng: () => number = Math.random) {
    this.rng = rng;
  }

  getRoom(code: string): RoomState | null {
    const room = this.rooms.get(code.trim().toUpperCase());
    return room ? this.toPublicState(room) : null;
  }

  roomExists(code: string): boolean {
    return this.rooms.has(code.trim().toUpperCase());
  }

  createRoom(params: {
    playerId: string;
    playerName: string;
    settings?: Partial<RoomSettings>;
    customStartingBalance?: number;
    preferredCode?: string;
  }): RoomState {
    const startingBalance = clampInt(
      params.settings?.startingBalance,
      100,
      1_000_000,
      1000
    );
    const minBet = clampInt(
      params.settings?.minBet,
      5,
      Math.max(5, startingBalance),
      Math.min(25, startingBalance)
    );
    const maxPlayers = clampInt(params.settings?.maxPlayers, 2, 4, 3);
    const deckCount = [1, 4, 6].includes(Number(params.settings?.deckCount))
      ? Number(params.settings?.deckCount)
      : 6;

    const code =
      params.preferredCode &&
      /^[A-Z0-9]{4,10}$/.test(params.preferredCode.trim().toUpperCase()) &&
      !this.rooms.has(params.preferredCode.trim().toUpperCase())
        ? params.preferredCode.trim().toUpperCase()
        : generateRoomCode(this.rooms);

    const shoe = createShoe(deckCount, this.rng);
    const hostBalance = clampInt(
      params.customStartingBalance,
      100,
      1_000_000,
      startingBalance
    );

    const host: PlayerSeat = {
      id: params.playerId,
      name: sanitizeName(params.playerName),
      seatIndex: 0,
      balance: hostBalance,
      pendingBet: 0,
      betConfirmed: false,
      hands: [],
      activeHandIndex: 0,
      connected: true,
      isHost: true,
    };

    const room: InternalRoom = {
      code,
      settings: {
        startingBalance,
        minBet,
        maxPlayers,
        deckCount,
      },
      phase: 'betting',
      roundNumber: 1,
      players: [host],
      dealerCards: [],
      shoe,
      shoeTotal: shoe.length,
      activePlayerId: null,
      lastActionText: `${host.name} a ouvert la table du Triangle.`,
      updatedAt: Date.now(),
    };

    this.rooms.set(code, room);
    return this.toPublicState(room);
  }

  joinRoom(params: {
    code: string;
    playerId: string;
    playerName: string;
    customStartingBalance?: number;
  }): RoomState {
    const normalizedCode = params.code.trim().toUpperCase();
    const room = this.rooms.get(normalizedCode);
    if (!room) {
      throw new Error("Table introuvable. Vérifiez le code ou le lien d'invitation.");
    }

    const existing = room.players.find((p) => p.id === params.playerId);
    if (existing) {
      existing.connected = true;
      if (params.playerName.trim()) {
        existing.name = sanitizeName(params.playerName);
      }
      room.updatedAt = Date.now();
      room.lastActionText = `${existing.name} est revenu à la table.`;
      return this.toPublicState(room);
    }

    if (room.players.length >= room.settings.maxPlayers) {
      throw new Error('Cette table est déjà complète.');
    }

    const usedSeats = new Set(room.players.map((p) => p.seatIndex));
    let seatIndex = 0;
    while (usedSeats.has(seatIndex)) {
      seatIndex++;
    }

    const playerBalance = clampInt(
      params.customStartingBalance,
      100,
      1_000_000,
      room.settings.startingBalance
    );

    const player: PlayerSeat = {
      id: params.playerId,
      name: sanitizeName(params.playerName),
      seatIndex,
      balance: playerBalance,
      pendingBet: 0,
      betConfirmed: false,
      hands: [],
      activeHandIndex: 0,
      connected: true,
      isHost: false,
    };

    room.players.push(player);
    room.players.sort((a, b) => a.seatIndex - b.seatIndex);
    room.updatedAt = Date.now();
    room.lastActionText = `${player.name} a rejoint la table.`;
    return this.toPublicState(room);
  }

  markDisconnected(code: string, playerId: string): RoomState | null {
    const room = this.rooms.get(code.trim().toUpperCase());
    if (!room) return null;
    const player = room.players.find((p) => p.id === playerId);
    if (!player) return null;
    player.connected = false;
    room.updatedAt = Date.now();
    return this.toPublicState(room);
  }

  leaveRoom(code: string, playerId: string): RoomState | null {
    const normalizedCode = code.trim().toUpperCase();
    const room = this.rooms.get(normalizedCode);
    if (!room) return null;

    const index = room.players.findIndex((p) => p.id === playerId);
    if (index === -1) return this.toPublicState(room);

    const [removed] = room.players.splice(index, 1);
    if (room.players.length === 0) {
      this.rooms.delete(normalizedCode);
      return null;
    }

    if (removed.isHost) {
      const nextHost = room.players.find((p) => p.connected) || room.players[0];
      if (nextHost) nextHost.isHost = true;
    }

    if (room.phase === 'player_turns' && room.activePlayerId === playerId) {
      this.advanceTurn(room);
    }

    room.lastActionText = `${removed.name} a quitté la table.`;
    room.updatedAt = Date.now();
    return this.toPublicState(room);
  }

  updateStartingBalance(code: string, playerId: string, amount: number): RoomState {
    const room = this.requireRoom(code);
    if (room.phase !== 'betting') {
      throw new Error('Impossible de modifier le solde pendant une manche.');
    }
    const player = this.requirePlayer(room, playerId);
    if (player.betConfirmed) {
      throw new Error('Annulez votre mise avant de modifier votre solde.');
    }
    const nextBalance = clampInt(amount, 100, 1_000_000, room.settings.startingBalance);
    player.balance = nextBalance;
    if (player.pendingBet > nextBalance) {
      player.pendingBet = 0;
    }
    room.lastActionText = `${player.name} a ajusté son solde à ${nextBalance} jetons.`;
    room.updatedAt = Date.now();
    return this.toPublicState(room);
  }

  setBet(code: string, playerId: string, amount: number): RoomState {
    const room = this.requireRoom(code);
    if (room.phase !== 'betting') {
      throw new Error('Les mises sont fermées pour cette manche.');
    }
    const player = this.requirePlayer(room, playerId);
    const nextBet = clampInt(amount, 0, player.balance, 0);
    player.pendingBet = nextBet;
    player.betConfirmed = false;
    room.updatedAt = Date.now();
    return this.toPublicState(room);
  }

  confirmBet(code: string, playerId: string): RoomState {
    const room = this.requireRoom(code);
    if (room.phase !== 'betting') {
      throw new Error('Les mises sont fermées pour cette manche.');
    }
    const player = this.requirePlayer(room, playerId);
    if (player.pendingBet < room.settings.minBet) {
      throw new Error(`La mise minimale est de ${room.settings.minBet} jetons.`);
    }
    if (player.pendingBet > player.balance) {
      throw new Error('Solde insuffisant pour cette mise.');
    }

    player.betConfirmed = true;
    room.lastActionText = `${player.name} mise ${player.pendingBet} jetons.`;
    room.updatedAt = Date.now();

    const eligiblePlayers = room.players.filter(
      (p) => p.connected && p.balance >= room.settings.minBet
    );
    const allEligibleConfirmed =
      eligiblePlayers.length > 0 &&
      eligiblePlayers.every((p) => p.betConfirmed);

    if (allEligibleConfirmed) {
      this.startDeal(room);
    }

    return this.toPublicState(room);
  }

  dealRound(code: string, playerId: string): RoomState {
    const room = this.requireRoom(code);
    if (room.phase !== 'betting') {
      throw new Error('Une manche est déjà en cours.');
    }
    const requester = this.requirePlayer(room, playerId);
    if (!requester.isHost) {
      throw new Error("Seul l'hôte peut lancer la distribution manuellement.");
    }

    for (const p of room.players) {
      if (!p.betConfirmed && p.pendingBet >= room.settings.minBet && p.pendingBet <= p.balance) {
        p.betConfirmed = true;
      }
    }

    const readyCount = room.players.filter((p) => p.betConfirmed).length;
    if (readyCount === 0) {
      throw new Error('Au moins un joueur doit placer une mise valide.');
    }

    this.startDeal(room);
    return this.toPublicState(room);
  }

  performAction(
    code: string,
    playerId: string,
    action: 'hit' | 'stand' | 'double' | 'split'
  ): RoomState {
    const room = this.requireRoom(code);
    if (room.phase !== 'player_turns') {
      throw new Error("Ce n'est pas la phase de jeu.");
    }
    if (room.activePlayerId !== playerId) {
      throw new Error("Ce n'est pas votre tour.");
    }

    const player = this.requirePlayer(room, playerId);
    const hand = player.hands[player.activeHandIndex];
    if (!hand || hand.isStood || hand.isBusted) {
      throw new Error('Cette main est déjà terminée.');
    }

    if (action === 'hit') {
      const card = this.drawCard(room);
      hand.cards.push(card);
      const evalResult = evaluateHand(hand.cards, hand.isSplitHand);
      hand.isBusted = evalResult.isBust;
      if (evalResult.isBust || evalResult.total === 21) {
        hand.isStood = true;
      }
      room.lastActionText = evalResult.isBust
        ? `${player.name} tire et dépasse 21 (${evalResult.total}).`
        : `${player.name} tire une carte (${evalResult.total}).`;
    } else if (action === 'stand') {
      hand.isStood = true;
      const evalResult = evaluateHand(hand.cards, hand.isSplitHand);
      room.lastActionText = `${player.name} reste à ${evalResult.total}.`;
    } else if (action === 'double') {
      if (!canDoubleHand(hand, player.balance)) {
        throw new Error('Impossible de doubler sur cette main.');
      }
      player.balance -= hand.bet;
      hand.bet *= 2;
      hand.isDoubled = true;
      const card = this.drawCard(room);
      hand.cards.push(card);
      const evalResult = evaluateHand(hand.cards, hand.isSplitHand);
      hand.isBusted = evalResult.isBust;
      hand.isStood = true;
      room.lastActionText = evalResult.isBust
        ? `${player.name} double et dépasse 21 (${evalResult.total}).`
        : `${player.name} double et s'arrête à ${evalResult.total}.`;
    } else if (action === 'split') {
      if (!canSplitHand(player.hands, player.activeHandIndex, player.balance)) {
        throw new Error('Impossible de séparer cette paire.');
      }
      const originalBet = hand.bet;
      player.balance -= originalBet;
      const [cardA, cardB] = hand.cards;
      const hand1 = createInitialHand(originalBet, [cardA, this.drawCard(room)], true);
      const hand2 = createInitialHand(originalBet, [cardB, this.drawCard(room)], true);
      if (evaluateHand(hand1.cards, true).total === 21) hand1.isStood = true;
      if (evaluateHand(hand2.cards, true).total === 21) hand2.isStood = true;
      player.hands = [hand1, hand2];
      player.activeHandIndex = 0;
      room.lastActionText = `${player.name} sépare sa paire en deux mains.`;
    }

    if (player.hands[player.activeHandIndex]?.isStood || player.hands[player.activeHandIndex]?.isBusted) {
      this.advanceTurn(room);
    }

    room.updatedAt = Date.now();
    return this.toPublicState(room);
  }

  nextRound(code: string, playerId: string): RoomState {
    const room = this.requireRoom(code);
    this.requirePlayer(room, playerId);
    if (room.phase !== 'settled') {
      throw new Error('La manche en cours doit se terminer avant de relancer.');
    }

    room.phase = 'betting';
    room.roundNumber += 1;
    room.dealerCards = [];
    room.activePlayerId = null;
    for (const p of room.players) {
      p.hands = [];
      p.activeHandIndex = 0;
      p.pendingBet = 0;
      p.betConfirmed = false;
    }
    room.lastActionText = `Manche ${room.roundNumber} : placez vos mises.`;
    room.updatedAt = Date.now();
    return this.toPublicState(room);
  }

  rebuy(code: string, playerId: string, amount?: number): RoomState {
    const room = this.requireRoom(code);
    const player = this.requirePlayer(room, playerId);
    if (room.phase === 'player_turns' && player.hands.length > 0) {
      throw new Error('Attendez la fin de la manche pour recharger.');
    }
    const topUp = clampInt(
      amount,
      room.settings.minBet,
      1_000_000,
      room.settings.startingBalance
    );
    player.balance += topUp;
    room.lastActionText = `${player.name} a rechargé ${topUp} jetons simulés.`;
    room.updatedAt = Date.now();
    return this.toPublicState(room);
  }

  private startDeal(room: InternalRoom): void {
    const minCardsNeeded = (room.players.length + 1) * 6;
    if (room.shoe.length < Math.max(20, minCardsNeeded)) {
      room.shoe = createShoe(room.settings.deckCount, this.rng);
      room.shoeTotal = room.shoe.length;
    }

    room.dealerCards = [];
    for (const player of room.players) {
      player.hands = [];
      player.activeHandIndex = 0;
      if (player.betConfirmed && player.pendingBet >= room.settings.minBet && player.pendingBet <= player.balance) {
        const bet = player.pendingBet;
        player.balance -= bet;
        player.pendingBet = 0;
        player.betConfirmed = false;
        const c1 = this.drawCard(room);
        const c2 = this.drawCard(room);
        player.hands = [createInitialHand(bet, [c1, c2], false)];
      } else {
        player.pendingBet = 0;
        player.betConfirmed = false;
      }
    }

    const d1 = this.drawCard(room);
    const d2 = this.drawCard(room);
    room.dealerCards = [d1, d2];

    const dealerEval = evaluateHand(room.dealerCards);
    if (dealerEval.isBlackjack) {
      this.settleRound(room, 'Le croupier a Blackjack !');
      return;
    }

    room.phase = 'player_turns';
    room.activePlayerId = null;
    this.advanceTurn(room);
    if (room.phase === 'player_turns') {
      const active = room.players.find((p) => p.id === room.activePlayerId);
      room.lastActionText = active
        ? `Cartes distribuées · Au tour de ${active.name}.`
        : 'Cartes distribuées.';
    }
    room.updatedAt = Date.now();
  }

  private advanceTurn(room: InternalRoom): void {
    const startIdx = room.activePlayerId
      ? room.players.findIndex((p) => p.id === room.activePlayerId)
      : 0;

    if (startIdx >= 0 && room.activePlayerId) {
      const current = room.players[startIdx];
      if (current) {
        const nextHandIdx = current.hands.findIndex(
          (h, idx) => idx >= current.activeHandIndex && !h.isStood && !h.isBusted
        );
        if (nextHandIdx !== -1) {
          current.activeHandIndex = nextHandIdx;
          room.activePlayerId = current.id;
          return;
        }
      }
    }

    const searchOrder = [
      ...room.players.slice(Math.max(0, startIdx)),
      ...room.players.slice(0, Math.max(0, startIdx)),
    ];

    for (const candidate of searchOrder) {
      if (candidate.id === room.activePlayerId && startIdx >= 0) continue;
      const openIdx = candidate.hands.findIndex((h) => !h.isStood && !h.isBusted);
      if (openIdx !== -1) {
        candidate.activeHandIndex = openIdx;
        room.activePlayerId = candidate.id;
        return;
      }
    }

    this.runDealerTurn(room);
  }

  private runDealerTurn(room: InternalRoom): void {
    room.activePlayerId = null;
    const anyLiveHand = room.players.some((p) =>
      p.hands.some((h) => !h.isBusted && !h.isBlackjack)
    );

    if (anyLiveHand) {
      while (dealerShouldHit(room.dealerCards)) {
        room.dealerCards.push(this.drawCard(room));
      }
    }

    const dealerEval = evaluateHand(room.dealerCards);
    const summary = dealerEval.isBust
      ? `Le croupier dépasse 21 (${dealerEval.total}) !`
      : `Le croupier s'arrête à ${dealerEval.total}.`;
    this.settleRound(room, summary);
  }

  private settleRound(room: InternalRoom, summaryText: string): void {
    room.phase = 'settled';
    room.activePlayerId = null;
    const dealerEval = evaluateHand(room.dealerCards);

    for (const player of room.players) {
      for (const hand of player.hands) {
        const { outcome, payout } = resolveHandOutcome(
          hand,
          dealerEval.total,
          dealerEval.isBlackjack
        );
        hand.outcome = outcome;
        hand.payout = payout;
        hand.isStood = true;
        player.balance += payout;
      }
    }

    room.lastActionText = summaryText;
    room.updatedAt = Date.now();
  }

  private drawCard(room: InternalRoom): Card {
    if (room.shoe.length === 0) {
      room.shoe = createShoe(room.settings.deckCount, this.rng);
      room.shoeTotal = room.shoe.length;
    }
    return room.shoe.pop()!;
  }

  private requireRoom(code: string): InternalRoom {
    const room = this.rooms.get(code.trim().toUpperCase());
    if (!room) {
      throw new Error("Table introuvable.");
    }
    return room;
  }

  private requirePlayer(room: InternalRoom, playerId: string): PlayerSeat {
    const player = room.players.find((p) => p.id === playerId);
    if (!player) {
      throw new Error("Vous n'êtes pas assis à cette table.");
    }
    return player;
  }

  private toPublicState(room: InternalRoom): RoomState {
    const hideDealerHole =
      room.phase === 'player_turns' && room.dealerCards.length >= 2;
    const visibleDealerCards: Card[] = room.dealerCards.map((c, idx) =>
      hideDealerHole && idx === 1
        ? { suit: 'spades', rank: 'A', hidden: true }
        : { ...c }
    );
    const dealerEval = evaluateHand(visibleDealerCards);

    return {
      code: room.code,
      settings: { ...room.settings },
      phase: room.phase,
      roundNumber: room.roundNumber,
      players: room.players.map((p) => ({
        ...p,
        hands: p.hands.map((h: PlayerHand) => ({
          ...h,
          cards: h.cards.map((c) => ({ ...c })),
        })),
      })),
      dealerCards: visibleDealerCards,
      dealerTotal: dealerEval.total,
      dealerIsSoft: dealerEval.isSoft,
      activePlayerId: room.activePlayerId,
      shoeRemaining: room.shoe.length,
      shoeTotal: room.shoeTotal,
      lastActionText: room.lastActionText,
    };
  }
}
