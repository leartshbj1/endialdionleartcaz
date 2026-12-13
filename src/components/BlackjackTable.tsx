import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Coins,
  HelpCircle,
  Link2,
  LogOut,
  Pencil,
  RefreshCw,
  RotateCcw,
  Shield,
  Sparkles,
  User as UserIcon,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useFirebaseAuth } from '../contexts/FirebaseAuthContext';
import {
  canDoubleHand,
  canSplitHand,
  canSurrenderHand,
  evaluateHand,
} from '../shared/blackjack';
import type {
  HandOutcome,
  PlayerAction,
  PlayerSeat,
  RoomState,
} from '../shared/types';
import { soundFX } from '../utils/sound';
import { PlayingCard } from './PlayingCard';
import { PWAInstallButton } from './PWAInstallButton';
import { RulesModal } from './RulesModal';
import { SalonEmblem } from './SalonEmblem';

interface BlackjackTableProps {
  room: RoomState;
  playerId: string;
  error: string | null;
  onClearError: () => void;
  onOpenUserMenu: () => void;
  onLeave: () => void;
  onUpdateBalance: (amount: number) => void;
  onSetBet: (amount: number) => void;
  onSetSideBets: (perfectPairsBet: number, twentyOnePlusThreeBet: number) => void;
  onRebet: () => void;
  onConfirmBet: () => void;
  onDealRound: () => void;
  onDecideInsurance: (take: boolean) => void;
  onSkipInsurance: () => void;
  onAction: (action: PlayerAction) => void;
  onNextRound: () => void;
  onRebuy: (amount?: number) => void;
}

const CHIP_VALUES = [10, 25, 50, 100, 500];
const SIDE_BET_STEPS = [0, 10, 25, 50, 100];

const CHIP_STYLES: Record<number, string> = {
  10: 'bg-[#1E3A8A] border-[#93C5FD] text-white',
  25: 'bg-[#14532D] border-[#86EFAC] text-white',
  50: 'bg-[#991B1B] border-[#FCA5A5] text-white',
  100: 'bg-[#1F2937] border-[#D4AF37] text-[#FDE68A]',
  500: 'bg-[#581C87] border-[#E9D5FF] text-white',
};

const OUTCOME_LABELS: Record<HandOutcome, { text: string; tone: string }> = {
  pending: { text: '', tone: '' },
  blackjack: { text: 'Blackjack !', tone: 'text-[#FDE68A]' },
  win: { text: 'Gagné', tone: 'text-emerald-300' },
  push: { text: 'Égalité', tone: 'text-[#D6E3DC]' },
  lose: { text: 'Perdu', tone: 'text-red-300' },
  bust: { text: 'Dépassé 21', tone: 'text-red-300' },
  surrender: { text: 'Abandon (1/2)', tone: 'text-amber-300' },
};

function nextSideBetAmount(current: number, maxAllowed: number): number {
  const idx = SIDE_BET_STEPS.indexOf(current);
  for (let offset = 1; offset <= SIDE_BET_STEPS.length; offset++) {
    const candidate = SIDE_BET_STEPS[(idx + offset) % SIDE_BET_STEPS.length];
    if (candidate <= maxAllowed) return candidate;
  }
  return 0;
}

function getSeatArcOffset(index: number, totalSeats: number): string {
  if (totalSeats === 3) {
    if (index === 1) return 'md:translate-y-4';
    return 'md:-translate-y-3';
  }
  if (totalSeats === 4) {
    if (index === 1 || index === 2) return 'lg:translate-y-4';
    return 'lg:-translate-y-3';
  }
  return '';
}

function getChipDiscStyle(amount: number): string {
  if (amount >= 500) return 'bg-[#581C87] border-[#E9D5FF] text-white';
  if (amount >= 100) return 'bg-[#1F2937] border-[#D4AF37] text-[#FDE68A]';
  if (amount >= 50) return 'bg-[#991B1B] border-[#FCA5A5] text-white';
  if (amount >= 25) return 'bg-[#14532D] border-[#86EFAC] text-white';
  return 'bg-[#1E3A8A] border-[#93C5FD] text-white';
}

export const BlackjackTable: React.FC<BlackjackTableProps> = ({
  room,
  playerId,
  error,
  onClearError,
  onOpenUserMenu,
  onLeave,
  onUpdateBalance,
  onSetBet,
  onSetSideBets,
  onRebet,
  onConfirmBet,
  onDealRound,
  onDecideInsurance,
  onSkipInsurance,
  onAction,
  onNextRound,
  onRebuy,
}) => {
  const { user, profile, syncRoundToProfile } = useFirebaseAuth();

  const [copied, setCopied] = useState(false);
  const [showInviteBox, setShowInviteBox] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [muted, setMuted] = useState(() => soundFX.isMuted());
  const [editingBalance, setEditingBalance] = useState(false);
  const [balanceDraft, setBalanceDraft] = useState('');

  const me = room.players.find((p) => p.id === playerId) || null;
  const inviteUrl = useMemo(() => {
    if (typeof window === 'undefined') return `?room=${room.code}`;
    return `${window.location.origin}/?room=${room.code}`;
  }, [room.code]);

  const totalTableCards =
    room.dealerCards.length +
    room.players.reduce(
      (sum, seat) =>
        sum + seat.hands.reduce((hSum, hand) => hSum + hand.cards.length, 0),
      0
    );
  const dealerHasHidden = room.dealerCards.some((c) => c.hidden);

  const prevPhaseRef = useRef(room.phase);
  const prevTotalCardsRef = useRef(totalTableCards);
  const prevDealerHadHiddenRef = useRef(dealerHasHidden);
  const syncedRoundRef = useRef<string | null>(null);

  useEffect(() => {
    return soundFX.subscribeMute(setMuted);
  }, []);

  useEffect(() => {
    if (totalTableCards > prevTotalCardsRef.current) {
      const added = totalTableCards - prevTotalCardsRef.current;
      if (added >= 3) {
        soundFX.playDealBurst(added);
      } else {
        soundFX.playCard();
      }
    } else if (
      prevDealerHadHiddenRef.current &&
      !dealerHasHidden &&
      room.dealerCards.length > 0
    ) {
      soundFX.playCardFlip();
    }

    prevTotalCardsRef.current = totalTableCards;
    prevDealerHadHiddenRef.current = dealerHasHidden;

    if (prevPhaseRef.current !== 'settled' && room.phase === 'settled' && me) {
      const hasBlackjack = me.hands.some((h) => h.outcome === 'blackjack');
      const wonMain = me.hands.some((h) => h.outcome === 'win');
      const wonSide = Boolean(
        me.sideBets.perfectPairsResult?.won ||
          me.sideBets.twentyOnePlusThreeResult?.won ||
          (me.insurancePayout || 0) > 0
      );
      const allPush =
        me.hands.length > 0 && me.hands.every((h) => h.outcome === 'push');

      if (hasBlackjack) {
        soundFX.playBlackjack();
      } else if (wonMain || wonSide) {
        soundFX.playWin();
      } else if (allPush) {
        soundFX.playPush();
      } else if (me.hands.length > 0) {
        soundFX.playBust();
      }
    }
    prevPhaseRef.current = room.phase;
  }, [
    dealerHasHidden,
    me,
    room.dealerCards.length,
    room.phase,
    totalTableCards,
  ]);

  // Persist settled round to Firestore user profile when signed in
  useEffect(() => {
    if (
      room.phase === 'settled' &&
      me &&
      me.hands.length > 0 &&
      user &&
      profile
    ) {
      const key = `${room.code}:${room.roundNumber}`;
      if (syncedRoundRef.current === key) return;
      syncedRoundRef.current = key;
      void syncRoundToProfile(room, me).catch(() => {
        // Error handler already logs structured info
      });
    }
  }, [me, profile, room, syncRoundToProfile, user]);

  const copyInviteLink = async () => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(inviteUrl);
      } else {
        setShowInviteBox(true);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setShowInviteBox(true);
    }
  };

  const toggleMute = () => {
    const next = soundFX.toggleMuted();
    setMuted(next);
  };

  const isMyTurn =
    room.phase === 'player_turns' && room.activePlayerId === playerId;
  const activeHand =
    me && me.hands[me.activeHandIndex] ? me.hands[me.activeHandIndex] : null;

  const canDouble = Boolean(
    isMyTurn && me && activeHand && canDoubleHand(activeHand, me.balance)
  );
  const canSplit = Boolean(
    isMyTurn && me && canSplitHand(me.hands, me.activeHandIndex, me.balance)
  );
  const canSurrender = Boolean(
    isMyTurn &&
      me &&
      activeHand &&
      canSurrenderHand(
        activeHand,
        me.hands.length,
        room.settings.allowSurrender
      )
  );

  const someoneHasBet = room.players.some(
    (p) => p.betConfirmed || p.pendingBet >= room.settings.minBet
  );

  const emptySeatCount = Math.max(
    0,
    room.settings.maxPlayers - room.players.length
  );
  const totalDisplayedSeats = room.players.length + emptySeatCount;

  const seatsGridCols =
    totalDisplayedSeats <= 2
      ? 'md:grid-cols-2 max-w-4xl'
      : totalDisplayedSeats === 3
      ? 'md:grid-cols-3 max-w-5xl'
      : 'md:grid-cols-2 lg:grid-cols-4 max-w-6xl';

  const handleSaveBalance = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Math.floor(Number(balanceDraft));
    if (Number.isFinite(val) && val >= 100) {
      soundFX.playChip();
      onUpdateBalance(val);
      setEditingBalance(false);
    }
  };

  const mySideTotal = me
    ? me.sideBets.perfectPairsBet + me.sideBets.twentyOnePlusThreeBet
    : 0;
  const myTotalPending = me ? me.pendingBet + mySideTotal : 0;

  const handleAddChip = (chip: number) => {
    if (!me || me.betConfirmed) return;
    const maxMain = Math.max(0, me.balance - mySideTotal);
    const next = Math.min(maxMain, me.pendingBet + chip);
    if (next !== me.pendingBet) {
      soundFX.playChip();
      onSetBet(next);
    }
  };

  const handleCyclePerfectPairs = () => {
    if (!me || me.betConfirmed) return;
    const maxAllowed = Math.max(
      0,
      me.balance - me.pendingBet - me.sideBets.twentyOnePlusThreeBet
    );
    const nextPP = nextSideBetAmount(me.sideBets.perfectPairsBet, maxAllowed);
    soundFX.playChip();
    onSetSideBets(nextPP, me.sideBets.twentyOnePlusThreeBet);
  };

  const handleCycleTwentyOnePlusThree = () => {
    if (!me || me.betConfirmed) return;
    const maxAllowed = Math.max(
      0,
      me.balance - me.pendingBet - me.sideBets.perfectPairsBet
    );
    const next213 = nextSideBetAmount(
      me.sideBets.twentyOnePlusThreeBet,
      maxAllowed
    );
    soundFX.playChip();
    onSetSideBets(me.sideBets.perfectPairsBet, next213);
  };

  const myInsuranceCost =
    me && me.hands[0] ? Math.floor(me.hands[0].bet / 2) : 0;
  const hasDisconnectedPendingInsurance = room.players.some(
    (p) => p.hands.length > 0 && !p.connected && p.insuranceDecision === 'pending'
  );

  const feltArcText = `BLACKJACK PAIE 3 POUR 2 · CROUPIER ${
    room.settings.dealerRule === 'S17' ? 'RESTE À 17' : 'TIRE SUR 17 SOUPLE'
  } · ASSURANCE 2 POUR 1`;

  return (
    <div className="relative min-h-dvh w-full flex flex-col justify-between overflow-x-clip bg-[#051510]">
      <div
        className="fixed inset-0 bg-cover bg-center pointer-events-none opacity-45"
        style={{
          backgroundImage:
            "url('/src/assets/images/game_card_table_felt_1797193047876.jpg')",
        }}
        aria-hidden="true"
      />
      <div
        className="fixed inset-0 bg-[radial-gradient(circle_at_50%_18%,_rgba(12,56,40,0.45)_0%,_rgba(5,19,14,0.92)_78%)] pointer-events-none"
        aria-hidden="true"
      />

      {/* Compact Top Perimeter Bar */}
      <header className="relative z-20 flex items-center justify-between gap-2 sm:gap-3 px-3 sm:px-6 py-2.5 border-b border-[#D4AF37]/20 bg-[#061913]/92">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <SalonEmblem className="w-8 h-8 shrink-0" />
          <div className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm min-w-0">
            <span className="hidden sm:inline font-display font-bold text-[#FFFDF8] whitespace-nowrap">
              Albanian Caz
            </span>
            <span className="hidden sm:inline text-[#78968A]" aria-hidden="true">
              ·
            </span>
            <span className="font-mono-num text-[#E5C158] font-bold tracking-wide whitespace-nowrap">
              {room.code}
            </span>
            <span className="hidden md:inline text-[#78968A]" aria-hidden="true">
              ·
            </span>
            <span className="hidden md:inline text-[#B8CCC3] whitespace-nowrap">
              Manche {room.roundNumber} · {room.settings.dealerRule}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void copyInviteLink()}
            className="min-h-[36px] sm:min-h-[40px] px-2 sm:px-3 py-1.5 rounded-lg bg-[#144333] hover:bg-[#19533F] border border-[#D4AF37]/35 text-[#FFF8E1] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-300" />
                <span className="hidden sm:inline">Lien copié</span>
              </>
            ) : (
              <>
                <Link2 className="w-3.5 h-3.5 text-[#E5C158]" />
                <span>
                  Inviter ({room.players.length}/{room.settings.maxPlayers})
                </span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenUserMenu}
            aria-label="Ouvrir le menu utilisateur et statistiques"
            className="min-w-[36px] min-h-[36px] sm:min-h-[40px] px-2 sm:px-2.5 flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-[#FFF8E1] text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <UserIcon className="w-4 h-4 text-[#E5C158]" />
            <span className="hidden md:inline">
              {user && profile ? profile.displayName : 'Stats'}
            </span>
          </button>

          <PWAInstallButton />

          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Activer le son' : 'Couper le son'}
            aria-pressed={muted}
            title={muted ? 'Activer les effets sonores' : 'Couper les effets sonores'}
            className={`min-w-[36px] min-h-[36px] sm:min-h-[40px] px-2 sm:px-2.5 flex items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold cursor-pointer whitespace-nowrap ${
              muted
                ? 'border-red-400/35 bg-red-950/40 text-red-200 hover:bg-red-950/60'
                : 'border-white/10 bg-white/5 hover:bg-white/10 text-[#D6E3DC]'
            }`}
          >
            {muted ? (
              <VolumeX className="w-4 h-4" />
            ) : (
              <Volume2 className="w-4 h-4 text-[#E5C158]" />
            )}
            <span className="hidden lg:inline">
              {muted ? 'Muet' : 'Son'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowRules(true)}
            aria-label="Afficher les règles du jeu"
            className="min-w-[36px] min-h-[36px] sm:min-w-[40px] sm:min-h-[40px] flex items-center justify-center rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-[#D6E3DC] cursor-pointer"
          >
            <HelpCircle className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onLeave}
            aria-label="Quitter la table"
            className="min-w-[36px] min-h-[36px] sm:min-w-[40px] sm:min-h-[40px] px-2 flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/5 hover:bg-red-950/60 hover:border-red-400/40 text-[#D6E3DC] hover:text-red-200 text-xs font-medium cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden md:inline">Quitter</span>
          </button>
        </div>
      </header>

      {/* Optional fallback invite box if clipboard wasn't available */}
      {showInviteBox && (
        <div className="relative z-20 mx-auto mt-2 max-w-lg w-[92%] rounded-xl bg-[#0A221A] border border-[#D4AF37]/40 p-3 flex items-center gap-2 text-xs">
          <input
            type="text"
            readOnly
            value={inviteUrl}
            aria-label="Lien d'invitation"
            onFocus={(e) => e.target.select()}
            className="flex-1 bg-[#061712] border border-white/15 rounded-lg px-2.5 py-1.5 font-mono-num text-[#FFF8E1]"
          />
          <button
            type="button"
            onClick={() => setShowInviteBox(false)}
            className="px-3 py-1.5 rounded-lg bg-white/10 text-white font-medium cursor-pointer"
          >
            OK
          </button>
        </div>
      )}

      {/* Curved Mahogany & Emerald Casino Table */}
      <main className="relative z-10 flex-1 flex flex-col justify-center items-center px-2.5 sm:px-5 py-2.5 sm:py-4 w-full max-w-[1260px] mx-auto">
        {/* Mahogany Rail Outer Rim */}
        <div className="w-full rounded-[28px] md:rounded-t-[136px] md:rounded-b-[52px] p-1.5 sm:p-2.5 bg-gradient-to-b from-[#4F2B17] via-[#361C0E] to-[#211007] shadow-[0_22px_65px_rgba(0,0,0,0.75)] border border-[#7C4B2B]/55">
          {/* Inner Brass Trim */}
          <div className="w-full rounded-[22px] md:rounded-t-[128px] md:rounded-b-[44px] border border-[#D4AF37]/45 overflow-hidden relative bg-[radial-gradient(ellipse_at_50%_14%,_#186348_0%,_#0D412F_52%,_#062118_100%)]">
            {/* Subtle felt texture overlay */}
            <div
              className="absolute inset-0 bg-cover bg-center opacity-20 mix-blend-overlay pointer-events-none"
              style={{
                backgroundImage:
                  "url('/src/assets/images/game_card_table_felt_1797193047876.jpg')",
              }}
              aria-hidden="true"
            />

            {/* Table Interior Content */}
            <div className="relative z-10 flex flex-col justify-between px-3 sm:px-7 pt-4 sm:pt-6 pb-5 md:pb-10 gap-3 sm:gap-4">
              {/* Top Dealer Zone + Physical Card Shoe (Sabot) */}
              <div className="relative flex flex-col items-center">
                {/* Physical Deck Shoe ("Sabot") on top-right */}
                <div
                  className="hidden sm:flex items-center gap-2.5 absolute right-2 top-0"
                  aria-label={`Sabot : ${room.shoeRemaining} cartes restantes`}
                >
                  <div className="relative w-11 h-14">
                    <div className="absolute inset-0 translate-x-1 -translate-y-1 rounded-md bg-[#08261C] border border-[#D4AF37]/50 shadow-md" />
                    <div className="absolute inset-0 translate-x-0.5 -translate-y-0.5 rounded-md bg-[#0A2E22] border border-[#D4AF37]/60 shadow-md" />
                    <div className="relative w-full h-full rounded-md bg-[#0B3527] border border-[#D4AF37]/80 flex items-center justify-center shadow-lg">
                      <span className="font-display text-xs font-bold text-[#E5C158]">
                        21
                      </span>
                    </div>
                  </div>
                  <div className="text-left">
                    <div className="text-[11px] font-semibold text-[#D6E3DC]">
                      Sabot
                    </div>
                    <div className="font-mono-num text-xs font-bold text-[#E5C158]">
                      {room.shoeRemaining} cartes
                    </div>
                  </div>
                </div>

                {/* Dealer Hand */}
                <section
                  aria-label="Main du croupier"
                  className="flex flex-col items-center justify-center min-h-[124px] sm:min-h-[164px]"
                >
                  <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#E2EDE8] mb-2.5">
                    <span>Croupier ({room.settings.dealerRule})</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num text-base sm:text-lg font-extrabold text-[#FFFDF8]">
                      {room.dealerCards.length > 0 ? room.dealerTotal : '—'}
                    </span>
                    {room.dealerCards.length > 0 &&
                      room.phase === 'settled' &&
                      room.dealerTotal > 21 && (
                        <span className="text-red-300 font-bold">
                          · Dépassé
                        </span>
                      )}
                  </div>

                  {room.dealerCards.length > 0 ? (
                    <div className="flex items-center justify-center flex-wrap gap-y-2 px-2">
                      {room.dealerCards.map((card, i) => (
                        <PlayingCard
                          key={`dealer-${i}-${card.rank}-${card.suit}-${card.hidden ? 'h' : 'v'}`}
                          card={card}
                          index={i}
                          total={room.dealerCards.length}
                          fan
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="flex items-center gap-3">
                      <div className="w-[74px] h-[106px] sm:w-[88px] sm:h-[126px] rounded-xl border border-dashed border-[#D4AF37]/40 bg-[#062218]/45 flex flex-col items-center justify-center text-center px-2">
                        <span className="font-display text-sm font-bold text-[#D4AF37]/80">
                          21
                        </span>
                        <span className="font-mono-num text-[11px] text-[#9BB5AA] mt-1">
                          Sabot {room.shoeRemaining}
                        </span>
                      </div>
                    </div>
                  )}
                </section>
              </div>

              {/* Printed Casino Felt Arc Ribbon */}
              <div className="w-full max-w-3xl mx-auto">
                <svg
                  viewBox="0 0 680 62"
                  className="hidden sm:block w-full h-11 overflow-visible select-none pointer-events-none"
                  aria-hidden="true"
                >
                  <defs>
                    <path
                      id="salon21-felt-arc"
                      d="M 40,10 Q 340,56 640,10"
                    />
                  </defs>
                  <path
                    d="M 28,6 Q 340,54 652,6"
                    fill="none"
                    stroke="rgba(212, 175, 55, 0.30)"
                    strokeWidth="1.2"
                  />
                  <path
                    d="M 52,18 Q 340,64 628,18"
                    fill="none"
                    stroke="rgba(212, 175, 55, 0.16)"
                    strokeWidth="1"
                  />
                  <text
                    fill="rgba(245, 230, 179, 0.82)"
                    fontSize="11.5"
                    fontWeight="700"
                    letterSpacing="2"
                  >
                    <textPath
                      href="#salon21-felt-arc"
                      startOffset="50%"
                      textAnchor="middle"
                    >
                      {feltArcText}
                    </textPath>
                  </text>
                </svg>

                <p className="sm:hidden text-center text-[10px] font-semibold tracking-wider text-[#E5C158]/80 pb-1">
                  Blackjack 3:2 · {room.settings.dealerRule} · Assurance 2:1
                </p>

                {/* Live Action Status Readout */}
                <div
                  role="status"
                  aria-live="polite"
                  className="text-center px-3 py-0.5 text-sm font-semibold text-[#FDE68A]"
                >
                  {room.lastActionText}
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="mx-auto flex items-center gap-3 rounded-xl bg-red-950/85 border border-red-400/40 px-4 py-2 text-xs text-red-200"
                >
                  <span>{error}</span>
                  <button
                    type="button"
                    onClick={onClearError}
                    className="underline font-semibold cursor-pointer"
                  >
                    OK
                  </button>
                </div>
              )}

              {/* Horseshoe Seated Players Around the Table */}
              <section
                aria-label="Joueurs autour de la table"
                className={`w-full mx-auto grid grid-cols-1 ${seatsGridCols} gap-3 sm:gap-5 items-start`}
              >
                {room.players.map((seat: PlayerSeat, seatIdx: number) => {
                  const isSelf = seat.id === playerId;
                  const isActive =
                    room.phase === 'player_turns' &&
                    room.activePlayerId === seat.id;
                  const sessionNet =
                    seat.balance -
                    seat.stats.initialBalance -
                    seat.stats.totalRebuys;

                  const activeMainBet =
                    seat.hands.length > 0
                      ? seat.hands.reduce((sum, h) => sum + h.bet, 0)
                      : seat.pendingBet;

                  const arcOffsetClass = getSeatArcOffset(
                    seatIdx,
                    totalDisplayedSeats
                  );

                  return (
                    <article
                      key={seat.id}
                      data-seat-player={seat.name}
                      className={`relative rounded-2xl p-3.5 sm:p-4 border transition-colors ${arcOffsetClass} ${
                        isSelf ? 'order-first md:order-none' : ''
                      } ${
                        isActive
                          ? 'bg-[#103D2F]/95 border-[#D4AF37] shadow-[0_0_0_2px_rgba(212,175,55,0.45),0_14px_30px_rgba(0,0,0,0.45)]'
                          : isSelf
                          ? 'bg-[#0A2C21]/92 border-[#D4AF37]/55 shadow-[0_12px_26px_rgba(0,0,0,0.35)]'
                          : 'bg-[#08231B]/88 border-white/14 shadow-[0_10px_22px_rgba(0,0,0,0.3)]'
                      }`}
                    >
                      {/* Felt Betting Circle & Side Bet Spots Facing the Dealer */}
                      <div className="flex items-center justify-center gap-3 pb-3 mb-2.5 border-b border-white/10">
                        {room.settings.allowSideBets && (
                          <div className="flex flex-col items-center">
                            <div
                              className={`w-9 h-9 rounded-full border border-dashed flex items-center justify-center font-mono-num text-[10px] font-bold ${
                                seat.sideBets.perfectPairsResult?.won
                                  ? 'bg-[#D4AF37] border-[#FFFDF8] text-[#071D15]'
                                  : seat.sideBets.perfectPairsBet > 0
                                  ? 'bg-[#D4AF37]/25 border-[#D4AF37] text-[#FDE68A]'
                                  : 'bg-[#061D15]/70 border-white/20 text-[#7A978B]'
                              }`}
                              title="Paire Parfaite"
                            >
                              {seat.sideBets.perfectPairsBet > 0
                                ? seat.sideBets.perfectPairsBet
                                : 'PP'}
                            </div>
                            {seat.sideBets.perfectPairsResult?.won && (
                              <span className="font-mono-num text-[10px] font-bold text-[#FDE68A] mt-0.5">
                                +{seat.sideBets.perfectPairsResult.payout}
                              </span>
                            )}
                          </div>
                        )}

                        {/* Main Casino Betting Spot */}
                        <div className="flex flex-col items-center">
                          <div
                            className={`w-12 h-12 rounded-full border-2 border-dashed flex items-center justify-center ${
                              activeMainBet > 0
                                ? 'border-[#D4AF37]/80 bg-[#061F17]/80'
                                : 'border-[#D4AF37]/35 bg-[#061B14]/55'
                            }`}
                          >
                            {activeMainBet > 0 ? (
                              <div
                                className={`w-9 h-9 rounded-full border-2 border-dashed flex items-center justify-center font-mono-num text-[11px] font-extrabold shadow-md ${getChipDiscStyle(
                                  activeMainBet
                                )}`}
                              >
                                {activeMainBet}
                              </div>
                            ) : (
                              <span className="text-[10px] font-semibold text-[#8DA99D]">
                                Mise
                              </span>
                            )}
                          </div>
                        </div>

                        {room.settings.allowSideBets && (
                          <div className="flex flex-col items-center">
                            <div
                              className={`w-9 h-9 rounded-full border border-dashed flex items-center justify-center font-mono-num text-[10px] font-bold ${
                                seat.sideBets.twentyOnePlusThreeResult?.won
                                  ? 'bg-[#D4AF37] border-[#FFFDF8] text-[#071D15]'
                                  : seat.sideBets.twentyOnePlusThreeBet > 0
                                  ? 'bg-[#D4AF37]/25 border-[#D4AF37] text-[#FDE68A]'
                                  : 'bg-[#061D15]/70 border-white/20 text-[#7A978B]'
                              }`}
                              title="21+3"
                            >
                              {seat.sideBets.twentyOnePlusThreeBet > 0
                                ? seat.sideBets.twentyOnePlusThreeBet
                                : '21+3'}
                            </div>
                            {seat.sideBets.twentyOnePlusThreeResult?.won && (
                              <span className="font-mono-num text-[10px] font-bold text-[#FDE68A] mt-0.5">
                                +{seat.sideBets.twentyOnePlusThreeResult.payout}
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Seat Header: Name, Turn State & Balance */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-sm font-bold text-[#FFFDF8] truncate">
                            <span className="truncate">{seat.name}</span>
                            {isSelf && (
                              <span className="text-xs font-semibold text-[#E5C158]">
                                (Vous)
                              </span>
                            )}
                            {seat.isHost && (
                              <span className="text-xs font-normal text-[#9BB5AA]">
                                · Hôte
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[#9BB5AA] mt-0.5 flex items-center gap-1.5 flex-wrap">
                            {!seat.connected ? (
                              <span className="text-amber-300">Déconnecté</span>
                            ) : isActive ? (
                              <span className="text-[#FDE68A] font-semibold">
                                {isSelf ? 'À votre tour' : 'Joue maintenant'}
                              </span>
                            ) : room.phase === 'insurance' &&
                              seat.hands.length > 0 ? (
                              <span className="text-[#E5C158]">
                                {seat.insuranceDecision === 'pending'
                                  ? 'Décide assurance...'
                                  : seat.insuranceDecision === 'taken'
                                  ? `Assuré (${seat.insuranceBet})`
                                  : 'Sans assurance'}
                              </span>
                            ) : room.phase === 'betting' ? (
                              <span>
                                {seat.betConfirmed
                                  ? `Validée · ${seat.pendingBet}`
                                  : seat.pendingBet > 0
                                  ? `Mise · ${seat.pendingBet}`
                                  : 'Choisit sa mise'}
                              </span>
                            ) : (
                              <span>
                                {seat.stats.handsPlayed > 0
                                  ? `${seat.stats.handsWon}/${seat.stats.handsPlayed} gagnées (${sessionNet >= 0 ? '+' : ''}${sessionNet})`
                                  : 'Assis à la table'}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="font-mono-num text-sm font-bold text-[#FFFDF8] flex items-center justify-end gap-1">
                            <Coins className="w-3.5 h-3.5 text-[#E5C158]" />
                            {seat.balance.toLocaleString('fr-FR')}
                          </div>
                          {isSelf &&
                            room.phase === 'betting' &&
                            room.roundNumber === 1 &&
                            !seat.betConfirmed &&
                            !editingBalance && (
                              <button
                                type="button"
                                onClick={() => {
                                  setBalanceDraft(String(seat.balance));
                                  setEditingBalance(true);
                                }}
                                className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#E5C158] hover:underline cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" />
                                Modifier solde
                              </button>
                            )}
                          {isSelf &&
                            (room.phase === 'betting' ||
                              room.phase === 'settled') &&
                            seat.balance < room.settings.minBet && (
                              <button
                                type="button"
                                onClick={() =>
                                  onRebuy(room.settings.startingBalance)
                                }
                                className="mt-1 inline-flex items-center gap-1 text-[11px] text-emerald-300 hover:underline font-semibold cursor-pointer"
                              >
                                <RefreshCw className="w-3 h-3" />
                                Recharger ({room.settings.startingBalance})
                              </button>
                            )}
                        </div>
                      </div>

                      {/* Inline starting balance editor before round 1 deal */}
                      {isSelf &&
                        editingBalance &&
                        room.phase === 'betting' && (
                          <form
                            onSubmit={handleSaveBalance}
                            className="mt-3 flex items-center gap-2"
                          >
                            <input
                              type="number"
                              min={100}
                              max={1000000}
                              step={50}
                              value={balanceDraft}
                              onChange={(e) => setBalanceDraft(e.target.value)}
                              aria-label="Nouveau solde de départ"
                              className="w-28 min-h-[36px] rounded-lg bg-[#061712] border border-[#D4AF37]/50 px-2.5 text-xs font-mono-num text-white"
                            />
                            <button
                              type="submit"
                              className="min-h-[36px] px-3 rounded-lg bg-[#D4AF37] text-[#071D15] text-xs font-bold cursor-pointer"
                            >
                              Valider
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingBalance(false)}
                              className="min-h-[36px] px-2 text-xs text-[#9BB5AA] hover:text-white cursor-pointer"
                            >
                              Annuler
                            </button>
                          </form>
                        )}

                      {/* Insurance chip readout when taken */}
                      {seat.insuranceBet > 0 && (
                        <div className="mt-2 inline-flex items-center gap-1 text-[11px] font-mono-num text-[#FDE68A]">
                          <Shield className="w-3 h-3" />
                          Assurance {seat.insuranceBet}
                          {(seat.insurancePayout || 0) > 0 &&
                            ` · +${seat.insurancePayout}`}
                        </div>
                      )}

                      {/* Cards Zone */}
                      <div className="mt-3 space-y-2.5">
                        {seat.hands.length > 0 ? (
                          seat.hands.map((hand, handIdx) => {
                            const evalRes = evaluateHand(
                              hand.cards,
                              hand.isSplitHand
                            );
                            const isCurrentHand =
                              isActive && seat.activeHandIndex === handIdx;
                            const outcomeMeta = OUTCOME_LABELS[hand.outcome];

                            return (
                              <div
                                key={`hand-${seat.id}-${handIdx}`}
                                className={`rounded-xl p-2.5 sm:p-3 ${
                                  isCurrentHand && seat.hands.length > 1
                                    ? 'bg-white/10 ring-1 ring-[#D4AF37]'
                                    : 'bg-[#051811]/65'
                                }`}
                              >
                                <div className="flex items-center justify-between text-xs mb-2.5">
                                  <span className="font-mono-num text-[#E5C158] font-semibold">
                                    Mise {hand.bet}
                                    {hand.isDoubled ? ' (×2)' : ''}
                                  </span>
                                  <span className="font-mono-num text-sm font-extrabold text-[#FFFDF8]">
                                    {evalRes.total}
                                    {evalRes.isSoft && !evalRes.isBlackjack
                                      ? ' souple'
                                      : ''}
                                  </span>
                                </div>

                                <div className="flex items-center justify-center flex-wrap gap-y-2 py-1">
                                  {hand.cards.map((c, ci) => (
                                    <PlayingCard
                                      key={`c-${seat.id}-${handIdx}-${ci}`}
                                      card={c}
                                      index={ci}
                                      total={hand.cards.length}
                                      compact={seat.hands.length > 1}
                                      fan={hand.cards.length <= 5}
                                    />
                                  ))}
                                </div>

                                {hand.outcome !== 'pending' && (
                                  <div
                                    className={`mt-2.5 text-xs font-bold ${outcomeMeta.tone} flex items-center justify-between`}
                                  >
                                    <span>{outcomeMeta.text}</span>
                                    {hand.payout > 0 && (
                                      <span className="font-mono-num">
                                        +{hand.payout.toLocaleString('fr-FR')}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })
                        ) : (
                          <div className="h-[74px] rounded-xl border border-dashed border-white/15 bg-[#051811]/35 flex flex-col items-center justify-center text-xs text-[#9BB5AA]">
                            {seat.pendingBet > 0 ? (
                              <span className="font-mono-num text-sm font-bold text-[#E5C158]">
                                Prêt · {seat.pendingBet} jetons
                              </span>
                            ) : (
                              <span>En attente de mise</span>
                            )}
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}

                {/* Empty Seats Around the Table for Friends */}
                {Array.from({ length: emptySeatCount }).map((_, idx) => {
                  const seatIdx = room.players.length + idx;
                  const arcOffsetClass = getSeatArcOffset(
                    seatIdx,
                    totalDisplayedSeats
                  );
                  return (
                    <div
                      key={`empty-seat-${idx}`}
                      className={`rounded-2xl border border-dashed border-[#D4AF37]/30 bg-[#061E16]/55 p-4 flex flex-col items-center justify-center text-center min-h-[116px] sm:min-h-[212px] gap-2.5 ${arcOffsetClass}`}
                    >
                      <div className="w-11 h-11 rounded-full border-2 border-dashed border-[#D4AF37]/30 flex items-center justify-center text-[10px] font-semibold text-[#8DA99D]">
                        Place {seatIdx + 1}
                      </div>
                      <span className="text-sm font-medium text-[#B8CCC3]">
                        Place libre · Le Triangle
                      </span>
                      <button
                        type="button"
                        onClick={() => void copyInviteLink()}
                        className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-white/8 hover:bg-white/14 border border-white/12 text-xs font-semibold text-[#F5E6B3] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        Inviter un ami
                      </button>
                    </div>
                  );
                })}
              </section>
            </div>
          </div>
        </div>
      </main>

      {/* Bottom Action Dock */}
      <footer className="sticky bottom-0 z-20 border-t border-[#D4AF37]/25 bg-[#061913]/95 px-3 sm:px-6 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="max-w-4xl mx-auto">
          {room.phase === 'betting' && me && (
            <div className="space-y-2">
              {!me.betConfirmed ? (
                <>
                  {(room.settings.allowSideBets ||
                    me.lastMainBet >= room.settings.minBet) && (
                    <div className="flex items-center justify-center gap-2 flex-wrap">
                      {me.lastMainBet >= room.settings.minBet &&
                        me.balance >= room.settings.minBet && (
                          <button
                            type="button"
                            onClick={() => {
                              soundFX.playChip();
                              onRebet();
                            }}
                            className="min-h-[36px] px-3 rounded-lg bg-[#144333] hover:bg-[#19533F] border border-[#D4AF37]/40 text-xs font-semibold text-[#FFF8E1] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <RotateCcw className="w-3.5 h-3.5 text-[#E5C158]" />
                            Même mise ({me.lastMainBet})
                          </button>
                        )}

                      {room.settings.allowSideBets && (
                        <>
                          <button
                            type="button"
                            onClick={handleCyclePerfectPairs}
                            className={`min-h-[36px] px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                              me.sideBets.perfectPairsBet > 0
                                ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#FDE68A]'
                                : 'bg-white/5 border-white/12 text-[#D6E3DC] hover:border-[#D4AF37]/50'
                            }`}
                          >
                            <Sparkles className="w-3.5 h-3.5 text-[#E5C158]" />
                            Paire Parfaite :{' '}
                            <span className="font-mono-num">
                              {me.sideBets.perfectPairsBet}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={handleCycleTwentyOnePlusThree}
                            className={`min-h-[36px] px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                              me.sideBets.twentyOnePlusThreeBet > 0
                                ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#FDE68A]'
                                : 'bg-white/5 border-white/12 text-[#D6E3DC] hover:border-[#D4AF37]/50'
                            }`}
                          >
                            <Sparkles className="w-3.5 h-3.5 text-[#E5C158]" />
                            21+3 :{' '}
                            <span className="font-mono-num">
                              {me.sideBets.twentyOnePlusThreeBet}
                            </span>
                          </button>
                        </>
                      )}
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5 sm:gap-3">
                    <div className="flex items-center justify-center gap-2 sm:gap-2.5 w-full sm:w-auto">
                      {CHIP_VALUES.map((chip) => {
                        const disabled = me.balance - myTotalPending < chip;
                        return (
                          <button
                            key={chip}
                            type="button"
                            disabled={disabled}
                            onClick={() => handleAddChip(chip)}
                            aria-label={`Ajouter ${chip} jetons`}
                            className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full border-2 border-dashed font-mono-num text-xs font-bold shadow-md transition-transform active:scale-95 disabled:opacity-35 cursor-pointer shrink-0 ${CHIP_STYLES[chip]}`}
                          >
                            {chip}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-2 w-full sm:w-auto justify-center">
                      <button
                        type="button"
                        onClick={() => {
                          onSetBet(0);
                        }}
                        disabled={myTotalPending === 0}
                        className="min-h-[44px] px-3 rounded-xl bg-white/8 hover:bg-white/14 disabled:opacity-35 text-xs font-semibold text-[#D6E3DC] cursor-pointer whitespace-nowrap"
                      >
                        Effacer
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          soundFX.playChip(2);
                          onSetBet(me.balance);
                        }}
                        disabled={me.balance < room.settings.minBet}
                        className="min-h-[44px] px-3 rounded-xl bg-white/8 hover:bg-white/14 disabled:opacity-35 text-xs font-semibold text-[#E5C158] cursor-pointer whitespace-nowrap"
                      >
                        Tapis
                      </button>
                      <button
                        type="button"
                        disabled={me.pendingBet < room.settings.minBet}
                        onClick={() => {
                          soundFX.playChip();
                          onConfirmBet();
                        }}
                        className="flex-1 sm:flex-none min-h-[44px] sm:min-h-[48px] px-4 sm:px-6 rounded-xl bg-[#D4AF37] hover:bg-[#E2BF4E] disabled:opacity-40 text-[#071D15] font-bold text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Valider ({myTotalPending})
                      </button>
                      {me.isHost && someoneHasBet && room.players.length > 1 && (
                        <button
                          type="button"
                          onClick={onDealRound}
                          className="min-h-[44px] sm:min-h-[48px] px-3.5 sm:px-4 rounded-xl border border-[#D4AF37]/40 bg-[#11392B] hover:bg-[#174B39] text-[#FFF8E1] font-semibold text-xs cursor-pointer whitespace-nowrap"
                        >
                          Distribuer
                        </button>
                      )}
                    </div>
                  </div>
                </>
              ) : (
                <div className="w-full flex flex-col sm:flex-row items-center justify-between gap-3">
                  <p className="text-sm text-[#D6E3DC]">
                    Mise validée (
                    <strong className="font-mono-num text-[#E5C158]">
                      {myTotalPending}
                    </strong>
                    ) · En attente des autres joueurs...
                  </p>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => onSetBet(me.pendingBet)}
                      className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                    >
                      Modifier ma mise
                    </button>
                    {me.isHost && (
                      <button
                        type="button"
                        onClick={onDealRound}
                        className="min-h-[44px] px-5 rounded-xl bg-[#D4AF37] hover:bg-[#E2BF4E] text-[#071D15] text-xs font-bold cursor-pointer whitespace-nowrap"
                      >
                        Distribuer maintenant
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {room.phase === 'insurance' && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              {me && me.hands.length > 0 && me.insuranceDecision === 'pending' ? (
                <>
                  <div className="text-xs sm:text-sm text-[#FFF8E1] flex items-center gap-2 text-center sm:text-left">
                    <Shield className="w-4 h-4 text-[#E5C158] shrink-0" />
                    <span>
                      Le croupier montre un As · Assurance à{' '}
                      <strong className="font-mono-num text-[#E5C158]">
                        {myInsuranceCost} jetons
                      </strong>{' '}
                      (paie 2:1) ?
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 w-full sm:w-auto justify-center">
                    <button
                      type="button"
                      onClick={() => {
                        soundFX.playChip();
                        onDecideInsurance(true);
                      }}
                      className="flex-1 sm:flex-none min-h-[46px] px-5 rounded-xl bg-[#D4AF37] hover:bg-[#E2BF4E] text-[#071D15] font-bold text-xs sm:text-sm cursor-pointer whitespace-nowrap"
                    >
                      Assurer ({myInsuranceCost})
                    </button>
                    <button
                      type="button"
                      onClick={() => onDecideInsurance(false)}
                      className="flex-1 sm:flex-none min-h-[46px] px-5 rounded-xl bg-[#144333] hover:bg-[#1A5641] border border-white/15 text-[#FFFDF8] font-bold text-xs sm:text-sm cursor-pointer whitespace-nowrap"
                    >
                      Refuser
                    </button>
                  </div>
                </>
              ) : (
                <div className="w-full flex items-center justify-center gap-3 py-1">
                  <p className="text-sm text-[#D6E3DC]">
                    En attente de la décision d'assurance des autres joueurs...
                  </p>
                  {me?.isHost && hasDisconnectedPendingInsurance && (
                    <button
                      type="button"
                      onClick={onSkipInsurance}
                      className="min-h-[40px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
                    >
                      Continuer
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {room.phase === 'player_turns' && (
            <div className="flex items-center justify-center gap-2 flex-wrap">
              {isMyTurn ? (
                <>
                  <button
                    type="button"
                    onClick={() => onAction('hit')}
                    className="min-h-[46px] min-w-[92px] sm:min-w-[108px] px-4 sm:px-5 rounded-xl bg-[#D4AF37] hover:bg-[#E2BF4E] text-[#071D15] font-bold text-sm transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Tirer
                  </button>
                  <button
                    type="button"
                    onClick={() => onAction('stand')}
                    className="min-h-[46px] min-w-[92px] sm:min-w-[108px] px-4 sm:px-5 rounded-xl bg-[#144333] hover:bg-[#1A5641] border border-white/15 text-[#FFFDF8] font-bold text-sm transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Rester
                  </button>
                  <button
                    type="button"
                    disabled={!canDouble}
                    onClick={() => {
                      soundFX.playChip();
                      onAction('double');
                    }}
                    className="min-h-[46px] min-w-[92px] sm:min-w-[104px] px-3.5 sm:px-4 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-35 text-[#FFFDF8] font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Doubler
                  </button>
                  <button
                    type="button"
                    disabled={!canSplit}
                    onClick={() => {
                      soundFX.playChip();
                      onAction('split');
                    }}
                    className="min-h-[46px] min-w-[92px] sm:min-w-[104px] px-3.5 sm:px-4 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-35 text-[#FFFDF8] font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Séparer
                  </button>
                  {room.settings.allowSurrender && (
                    <button
                      type="button"
                      disabled={!canSurrender}
                      onClick={() => onAction('surrender')}
                      className="min-h-[46px] min-w-[92px] sm:min-w-[104px] px-3.5 sm:px-4 rounded-xl bg-white/8 hover:bg-red-950/50 border border-white/10 disabled:opacity-35 text-[#D6E3DC] font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Abandon
                    </button>
                  )}
                </>
              ) : (
                <p className="py-2.5 text-sm text-[#D6E3DC]">
                  En attente de{' '}
                  <strong className="text-[#E5C158]">
                    {room.players.find((p) => p.id === room.activePlayerId)
                      ?.name || 'un joueur'}
                  </strong>
                  ...
                </p>
              )}
            </div>
          )}

          {room.phase === 'settled' && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="text-sm text-[#D6E3DC] text-center sm:text-left">
                Manche terminée · Solde actuel :{' '}
                <strong className="font-mono-num text-[#FFFDF8]">
                  {me ? me.balance.toLocaleString('fr-FR') : 0} jetons
                </strong>
              </div>
              <button
                type="button"
                onClick={onNextRound}
                className="w-full sm:w-auto min-h-[48px] px-7 rounded-xl bg-[#D4AF37] hover:bg-[#E2BF4E] text-[#071D15] font-bold text-sm transition-colors cursor-pointer whitespace-nowrap"
              >
                Manche suivante
              </button>
            </div>
          )}
        </div>
      </footer>

      <RulesModal
        open={showRules}
        onClose={() => setShowRules(false)}
        settings={room.settings}
      />
    </div>
  );
};
