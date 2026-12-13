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
import type {
  Card,
  ClientMessage,
  PlayerAction,
  PlayerHand,
  PlayerSeat,
  RoomPhase,
  RoomPreview,
  RoomSettings,
  RoomState,
} from './types';

interface InternalRoom {
  code: string;
  settings: Required<RoomSettings>;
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

function clampInt(
  value: unknown,
  min: number,
  max: number,
  fallback: number
): number {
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

function createEmptySeat(params: {
  id: string;
  name: string;
  seatIndex: number;
  balance: number;
  isHost: boolean;
}): PlayerSeat {
  return {
    id: params.id,
    name: params.name,
    seatIndex: params.seatIndex,
    balance: params.balance,
    pendingBet: 0,
    betConfirmed: false,
    sideBets: {
      perfectPairsBet: 0,
      twentyOnePlusThreeBet: 0,
      perfectPairsResult: null,
      twentyOnePlusThreeResult: null,
    },
    insuranceBet: 0,
    insuranceDecision: 'declined',
    insurancePayout: 0,
    lastMainBet: 0,
    lastPerfectPairsBet: 0,
    lastTwentyOnePlusThreeBet: 0,
    hands: [],
    activeHandIndex: 0,
    connected: true,
    isHost: params.isHost,
    stats: {
      initialBalance: params.balance,
      totalRebuys: 0,
      handsPlayed: 0,
      handsWon: 0,
      blackjacks: 0,
      sideBetWins: 0,
      sideBetNet: 0,
    },
  };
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

  getRoomPreview(code: string): RoomPreview | null {
    const room = this.getRoom(code);
    if (!room) return null;
    return {
      code: room.code,
      settings: room.settings,
      playerCount: room.players.length,
      phase: room.phase,
      players: room.players.map((p) => ({
        name: p.name,
        connected: p.connected,
      })),
    };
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
    const dealerRule = params.settings?.dealerRule === 'H17' ? 'H17' : 'S17';
    const allowSurrender = params.settings?.allowSurrender ?? true;
    const allowInsurance = params.settings?.allowInsurance ?? true;
    const allowSideBets = params.settings?.allowSideBets ?? true;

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

    const host = createEmptySeat({
      id: params.playerId,
      name: sanitizeName(params.playerName),
      seatIndex: 0,
      balance: hostBalance,
      isHost: true,
    });

    const room: InternalRoom = {
      code,
      settings: {
        startingBalance,
        minBet,
        maxPlayers,
        deckCount,
        dealerRule,
        allowSurrender,
        allowInsurance,
        allowSideBets,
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
      throw new Error(
        "Table introuvable. Vérifiez le code ou le lien d'invitation."
      );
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

    const player = createEmptySeat({
      id: params.playerId,
      name: sanitizeName(params.playerName),
      seatIndex,
      balance: playerBalance,
      isHost: false,
    });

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
    if (room.phase === 'insurance' && player.insuranceDecision === 'pending') {
      player.insuranceDecision = 'declined';
      this.checkInsuranceResolution(room);
    }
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

    if (room.phase === 'insurance') {
      this.checkInsuranceResolution(room);
    } else if (
      room.phase === 'player_turns' &&
      room.activePlayerId === playerId
    ) {
      this.advanceTurn(room);
    }

    room.lastActionText = `${removed.name} a quitté la table.`;
    room.updatedAt = Date.now();
    return this.toPublicState(room);
  }

  updateStartingBalance(
    code: string,
    playerId: string,
    amount: number
  ): RoomState {
    const room = this.requireRoom(code);
    if (room.phase !== 'betting') {
      throw new Error('Impossible de modifier le solde pendant une manche.');
    }
    const player = this.requirePlayer(room, playerId);
    if (player.betConfirmed) {
      throw new Error('Annulez votre mise avant de modifier votre solde.');
    }
    const nextBalance = clampInt(
      amount,
      100,
      1_000_000,
      room.settings.startingBalance
    );
    player.balance = nextBalance;
    if (room.roundNumber === 1) {
      player.stats.initialBalance = nextBalance;
    }
    const sideTotal =
      player.sideBets.perfectPairsBet + player.sideBets.twentyOnePlusThreeBet;
    if (player.pendingBet + sideTotal > nextBalance) {
      player.pendingBet = Math.min(player.pendingBet, nextBalance);
      player.sideBets.perfectPairsBet = 0;
      player.sideBets.twentyOnePlusThreeBet = 0;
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
    const requested = clampInt(amount, 0, player.balance, 0);

    if (requested === 0 || requested === player.balance) {
      player.pendingBet = requested;
      if (requested === 0 || requested + player.sideBets.perfectPairsBet + player.sideBets.twentyOnePlusThreeBet > player.balance) {
        player.sideBets.perfectPairsBet = 0;
        player.sideBets.twentyOnePlusThreeBet = 0;
      }
    } else {
      const sideTotal =
        player.sideBets.perfectPairsBet + player.sideBets.twentyOnePlusThreeBet;
      const maxMain = Math.max(0, player.balance - sideTotal);
      player.pendingBet = Math.min(requested, maxMain);
    }

    player.betConfirmed = false;
    room.updatedAt = Date.now();
    return this.toPublicState(room);
  }

  setSideBets(
    code: string,
    playerId: string,
    perfectPairsBet: number,
    twentyOnePlusThreeBet: number
  ): RoomState {
    const room = this.requireRoom(code);
    if (room.phase !== 'betting') {
      throw new Error('Les mises sont fermées pour cette manche.');
    }
    const player = this.requirePlayer(room, playerId);
    if (!room.settings.allowSideBets) {
      player.sideBets.perfectPairsBet = 0;
      player.sideBets.twentyOnePlusThreeBet = 0;
      return this.toPublicState(room);
    }

    const availableForSides = Math.max(0, player.balance - player.pendingBet);
    const safePP = clampInt(perfectPairsBet, 0, availableForSides, 0);
    const remainingFor213 = Math.max(0, availableForSides - safePP);
    const safe213 = clampInt(twentyOnePlusThreeBet, 0, remainingFor213, 0);

    player.sideBets.perfectPairsBet = safePP;
    player.sideBets.twentyOnePlusThreeBet = safe213;
    player.betConfirmed = false;
    room.updatedAt = Date.now();
    return this.toPublicState(room);
  }

  rebet(code: string, playerId: string): RoomState {
    const room = this.requireRoom(code);
    if (room.phase !== 'betting') {
      throw new Error('Les mises sont fermées pour cette manche.');
    }
    const player = this.requirePlayer(room, playerId);
    if (player.lastMainBet < room.settings.minBet) {
      throw new Error('Aucune mise précédente à rejouer.');
    }
    if (player.balance < room.settings.minBet) {
      throw new Error('Solde insuffisant pour rejouer cette mise.');
    }

    const main = Math.min(player.balance, player.lastMainBet);
    let pp = room.settings.allowSideBets ? player.lastPerfectPairsBet : 0;
    let t21 = room.settings.allowSideBets ? player.lastTwentyOnePlusThreeBet : 0;

    if (main + pp + t21 > player.balance) {
      const spare = Math.max(0, player.balance - main);
      pp = Math.min(pp, spare);
      t21 = Math.min(t21, Math.max(0, spare - pp));
    }

    player.pendingBet = main;
    player.sideBets.perfectPairsBet = pp;
    player.sideBets.twentyOnePlusThreeBet = t21;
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
      throw new Error(
        `La mise minimale est de ${room.settings.minBet} jetons.`
      );
    }
    const totalStake =
      player.pendingBet +
      player.sideBets.perfectPairsBet +
      player.sideBets.twentyOnePlusThreeBet;
    if (totalStake > player.balance) {
      throw new Error('Solde insuffisant pour la mise et les side bets.');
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
      throw new Error(
        "Seul l'hôte peut lancer la distribution manuellement."
      );
    }

    for (const p of room.players) {
      const total =
        p.pendingBet +
        p.sideBets.perfectPairsBet +
        p.sideBets.twentyOnePlusThreeBet;
      if (
        !p.betConfirmed &&
        p.pendingBet >= room.settings.minBet &&
        total <= p.balance
      ) {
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

  decideInsurance(code: string, playerId: string, take: boolean): RoomState {
    const room = this.requireRoom(code);
    if (room.phase !== 'insurance') {
      throw new Error("L'assurance n'est pas proposée actuellement.");
    }
    const player = this.requirePlayer(room, playerId);
    if (player.hands.length === 0 || player.insuranceDecision !== 'pending') {
      throw new Error("Vous avez déjà répondu pour l'assurance.");
    }

    const insuranceCost = Math.floor(player.hands[0].bet / 2);
    if (take) {
      if (insuranceCost <= 0 || player.balance < insuranceCost) {
        throw new Error("Solde insuffisant pour l'assurance.");
      }
      player.balance -= insuranceCost;
      player.insuranceBet = insuranceCost;
      player.insuranceDecision = 'taken';
      room.lastActionText = `${player.name} prend l'assurance (${insuranceCost} jetons).`;
    } else {
      player.insuranceBet = 0;
      player.insuranceDecision = 'declined';
      room.lastActionText = `${player.name} refuse l'assurance.`;
    }

    this.checkInsuranceResolution(room);
    room.updatedAt = Date.now();
    return this.toPublicState(room);
  }

  skipInsurance(code: string, playerId: string): RoomState {
    const room = this.requireRoom(code);
    const requester = this.requirePlayer(room, playerId);
    if (!requester.isHost || room.phase !== 'insurance') {
      return this.toPublicState(room);
    }
    for (const p of room.players) {
      if (p.insuranceDecision === 'pending' && !p.connected) {
        p.insuranceDecision = 'declined';
      }
    }
    this.checkInsuranceResolution(room);
    room.updatedAt = Date.now();
    return this.toPublicState(room);
  }

  performAction(
    code: string,
    playerId: string,
    action: PlayerAction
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
    if (!hand || hand.isStood || hand.isBusted || hand.isSurrendered) {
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
      const hand1 = createInitialHand(
        originalBet,
        [cardA, this.drawCard(room)],
        true
      );
      const hand2 = createInitialHand(
        originalBet,
        [cardB, this.drawCard(room)],
        true
      );
      if (evaluateHand(hand1.cards, true).total === 21) hand1.isStood = true;
      if (evaluateHand(hand2.cards, true).total === 21) hand2.isStood = true;
      player.hands = [hand1, hand2];
      player.activeHandIndex = 0;
      room.lastActionText = `${player.name} sépare sa paire en deux mains.`;
    } else if (action === 'surrender') {
      if (
        !canSurrenderHand(
          hand,
          player.hands.length,
          room.settings.allowSurrender
        )
      ) {
        throw new Error("Impossible d'abandonner cette main.");
      }
      hand.isSurrendered = true;
      hand.isStood = true;
      hand.outcome = 'surrender';
      room.lastActionText = `${player.name} abandonne et récupère la moitié de sa mise.`;
    }

    if (
      player.hands[player.activeHandIndex]?.isStood ||
      player.hands[player.activeHandIndex]?.isBusted ||
      player.hands[player.activeHandIndex]?.isSurrendered
    ) {
      this.advanceTurn(room);
    }

    room.updatedAt = Date.now();
    return this.toPublicState(room);
  }

  nextRound(code: string, playerId: string): RoomState {
    const room = this.requireRoom(code);
    this.requirePlayer(room, playerId);
    if (room.phase !== 'settled') {
      throw new Error(
        'La manche en cours doit se terminer avant de relancer.'
      );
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
      p.sideBets = {
        perfectPairsBet: 0,
        twentyOnePlusThreeBet: 0,
        perfectPairsResult: null,
        twentyOnePlusThreeResult: null,
      };
      p.insuranceBet = 0;
      p.insuranceDecision = 'declined';
      p.insurancePayout = 0;
    }
    room.lastActionText = `Manche ${room.roundNumber} : placez vos mises.`;
    room.updatedAt = Date.now();
    return this.toPublicState(room);
  }

  rebuy(code: string, playerId: string, amount?: number): RoomState {
    const room = this.requireRoom(code);
    const player = this.requirePlayer(room, playerId);
    if (
      (room.phase === 'player_turns' || room.phase === 'insurance') &&
      player.hands.length > 0
    ) {
      throw new Error('Attendez la fin de la manche pour recharger.');
    }
    const topUp = clampInt(
      amount,
      room.settings.minBet,
      1_000_000,
      room.settings.startingBalance
    );
    player.balance += topUp;
    player.stats.totalRebuys += topUp;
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
    const d1 = this.drawCard(room);
    const d2 = this.drawCard(room);

    const sideWinMessages: string[] = [];

    for (const player of room.players) {
      player.hands = [];
      player.activeHandIndex = 0;
      player.insuranceBet = 0;
      player.insuranceDecision = 'declined';
      player.insurancePayout = 0;
      player.sideBets.perfectPairsResult = null;
      player.sideBets.twentyOnePlusThreeResult = null;

      const ppBet = room.settings.allowSideBets
        ? player.sideBets.perfectPairsBet
        : 0;
      const t21Bet = room.settings.allowSideBets
        ? player.sideBets.twentyOnePlusThreeBet
        : 0;
      const totalStake = player.pendingBet + ppBet + t21Bet;

      if (
        player.betConfirmed &&
        player.pendingBet >= room.settings.minBet &&
        totalStake <= player.balance
      ) {
        const bet = player.pendingBet;
        player.balance -= totalStake;
        player.lastMainBet = bet;
        player.lastPerfectPairsBet = ppBet;
        player.lastTwentyOnePlusThreeBet = t21Bet;
        player.pendingBet = 0;
        player.betConfirmed = false;

        const c1 = this.drawCard(room);
        const c2 = this.drawCard(room);
        player.hands = [createInitialHand(bet, [c1, c2], false)];

        if (ppBet > 0) {
          const ppRes = evaluatePerfectPairs([c1, c2], ppBet);
          player.sideBets.perfectPairsResult = ppRes;
          player.balance += ppRes.payout;
          player.stats.sideBetNet += ppRes.payout - ppBet;
          if (ppRes.won) {
            player.stats.sideBetWins += 1;
            sideWinMessages.push(`${player.name} (${ppRes.label})`);
          }
        }

        if (t21Bet > 0) {
          const t21Res = evaluateTwentyOnePlusThree([c1, c2], d1, t21Bet);
          player.sideBets.twentyOnePlusThreeResult = t21Res;
          player.balance += t21Res.payout;
          player.stats.sideBetNet += t21Res.payout - t21Bet;
          if (t21Res.won) {
            player.stats.sideBetWins += 1;
            sideWinMessages.push(`${player.name} (21+3 ${t21Res.label})`);
          }
        }
      } else {
        player.pendingBet = 0;
        player.betConfirmed = false;
        player.sideBets.perfectPairsBet = 0;
        player.sideBets.twentyOnePlusThreeBet = 0;
      }
    }

    room.dealerCards = [d1, d2];

    // Check Insurance if dealer shows Ace
    if (d1.rank === 'A' && room.settings.allowInsurance) {
      let anyEligible = false;
      for (const p of room.players) {
        if (p.hands.length > 0 && p.connected) {
          const cost = Math.floor(p.hands[0].bet / 2);
          if (cost > 0 && p.balance >= cost) {
            p.insuranceDecision = 'pending';
            anyEligible = true;
          }
        }
      }
      if (anyEligible) {
        room.phase = 'insurance';
        room.activePlayerId = null;
        room.lastActionText =
          sideWinMessages.length > 0
            ? `Side Bet : ${sideWinMessages.join(', ')} · As du croupier : Assurance ?`
            : "Le croupier montre un As : prenez-vous l'assurance ?";
        room.updatedAt = Date.now();
        return;
      }
    }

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
      const sidePrefix =
        sideWinMessages.length > 0
          ? `${sideWinMessages.join(', ')} · `
          : '';
      room.lastActionText = active
        ? `${sidePrefix}Cartes distribuées · Au tour de ${active.name}.`
        : `${sidePrefix}Cartes distribuées.`;
    }
    room.updatedAt = Date.now();
  }

  private checkInsuranceResolution(room: InternalRoom): void {
    const stillPending = room.players.some(
      (p) => p.hands.length > 0 && p.connected && p.insuranceDecision === 'pending'
    );
    if (stillPending) return;

    const dealerEval = evaluateHand(room.dealerCards);
    if (dealerEval.isBlackjack) {
      let anyPaid = false;
      for (const p of room.players) {
        if (p.insuranceBet > 0) {
          const payout = p.insuranceBet * 3;
          p.insurancePayout = payout;
          p.balance += payout;
          anyPaid = true;
        }
      }
      this.settleRound(
        room,
        anyPaid
          ? 'Le croupier a Blackjack · Assurance payée 2 pour 1 !'
          : 'Le croupier a Blackjack !'
      );
      return;
    }

    room.phase = 'player_turns';
    room.activePlayerId = null;
    this.advanceTurn(room);
    if (room.phase === 'player_turns') {
      const active = room.players.find((p) => p.id === room.activePlayerId);
      room.lastActionText = active
        ? `Pas de Blackjack croupier · Au tour de ${active.name}.`
        : 'Pas de Blackjack croupier.';
    }
  }

  private advanceTurn(room: InternalRoom): void {
    const startIdx = room.activePlayerId
      ? room.players.findIndex((p) => p.id === room.activePlayerId)
      : 0;

    if (startIdx >= 0 && room.activePlayerId) {
      const current = room.players[startIdx];
      if (current) {
        const nextHandIdx = current.hands.findIndex(
          (h, idx) =>
            idx >= current.activeHandIndex &&
            !h.isStood &&
            !h.isBusted &&
            !h.isSurrendered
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
      const openIdx = candidate.hands.findIndex(
        (h) => !h.isStood && !h.isBusted && !h.isSurrendered
      );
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
      p.hands.some((h) => !h.isBusted && !h.isBlackjack && !h.isSurrendered)
    );

    if (anyLiveHand) {
      while (dealerShouldHit(room.dealerCards, room.settings.dealerRule)) {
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

        player.stats.handsPlayed += 1;
        if (outcome === 'win' || outcome === 'blackjack') {
          player.stats.handsWon += 1;
        }
        if (outcome === 'blackjack') {
          player.stats.blackjacks += 1;
        }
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
      throw new Error('Table introuvable.');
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
      (room.phase === 'player_turns' || room.phase === 'insurance') &&
      room.dealerCards.length >= 2;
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
        sideBets: {
          ...p.sideBets,
          perfectPairsResult: p.sideBets.perfectPairsResult
            ? { ...p.sideBets.perfectPairsResult }
            : null,
          twentyOnePlusThreeResult: p.sideBets.twentyOnePlusThreeResult
            ? { ...p.sideBets.twentyOnePlusThreeResult }
            : null,
        },
        stats: { ...p.stats },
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

export type DispatchResult =
  | { kind: 'state'; state: RoomState }
  | { kind: 'left'; updatedState: RoomState | null }
  | { kind: 'preview'; preview: RoomPreview | null };

export function dispatchRoomMessage(
  manager: BlackjackRoomManager,
  msg: ClientMessage
): DispatchResult {
  switch (msg.type) {
    case 'room:create': {
      if (!msg.playerId || typeof msg.playerId !== 'string') {
        throw new Error('Identifiant joueur manquant.');
      }
      return {
        kind: 'state',
        state: manager.createRoom({
          playerId: msg.playerId,
          playerName: msg.playerName,
          settings: msg.settings,
          customStartingBalance: msg.customStartingBalance,
        }),
      };
    }
    case 'room:join': {
      if (!msg.playerId || typeof msg.playerId !== 'string' || !msg.code) {
        throw new Error('Code de table ou joueur manquant.');
      }
      return {
        kind: 'state',
        state: manager.joinRoom({
          code: msg.code,
          playerId: msg.playerId,
          playerName: msg.playerName,
          customStartingBalance: msg.customStartingBalance,
        }),
      };
    }
    case 'room:preview': {
      return {
        kind: 'preview',
        preview: manager.getRoomPreview(msg.code),
      };
    }
    case 'room:leave': {
      return {
        kind: 'left',
        updatedState: manager.leaveRoom(msg.code, msg.playerId),
      };
    }
    case 'room:update_balance': {
      return {
        kind: 'state',
        state: manager.updateStartingBalance(
          msg.code,
          msg.playerId,
          msg.amount
        ),
      };
    }
    case 'bet:set': {
      return {
        kind: 'state',
        state: manager.setBet(msg.code, msg.playerId, msg.amount),
      };
    }
    case 'bet:side': {
      return {
        kind: 'state',
        state: manager.setSideBets(
          msg.code,
          msg.playerId,
          msg.perfectPairsBet,
          msg.twentyOnePlusThreeBet
        ),
      };
    }
    case 'bet:rebet': {
      return {
        kind: 'state',
        state: manager.rebet(msg.code, msg.playerId),
      };
    }
    case 'bet:confirm': {
      return {
        kind: 'state',
        state: manager.confirmBet(msg.code, msg.playerId),
      };
    }
    case 'round:deal': {
      return {
        kind: 'state',
        state: manager.dealRound(msg.code, msg.playerId),
      };
    }
    case 'insurance:decide': {
      return {
        kind: 'state',
        state: manager.decideInsurance(msg.code, msg.playerId, msg.take),
      };
    }
    case 'insurance:skip': {
      return {
        kind: 'state',
        state: manager.skipInsurance(msg.code, msg.playerId),
      };
    }
    case 'turn:action': {
      return {
        kind: 'state',
        state: manager.performAction(msg.code, msg.playerId, msg.action),
      };
    }
    case 'round:next': {
      return {
        kind: 'state',
        state: manager.nextRound(msg.code, msg.playerId),
      };
    }
    case 'player:rebuy': {
      return {
        kind: 'state',
        state: manager.rebuy(msg.code, msg.playerId, msg.amount),
      };
    }
    default: {
      throw new Error('Action non reconnue.');
    }
  }
}
