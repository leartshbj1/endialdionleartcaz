import React, { useEffect, useState } from 'react';
import { ArrowRight, Link2, SlidersHorizontal, User as UserIcon, Users, Volume2, VolumeX } from 'lucide-react';
import { useFirebaseAuth } from '../contexts/FirebaseAuthContext';
import type { DealerRule, RoomPreview, RoomSettings } from '../shared/types';
import { soundFX } from '../utils/sound';
import { SalonEmblem } from './SalonEmblem';
import { PlayingCard } from './PlayingCard';
import { PWAInstallButton } from './PWAInstallButton';

interface LobbyScreenProps {
  initialRoomCode: string | null;
  connected: boolean;
  joining: boolean;
  error: string | null;
  onClearError: () => void;
  onOpenUserMenu: () => void;
  onPreviewRoom: (code: string) => Promise<RoomPreview | null>;
  onCreateRoom: (
    playerName: string,
    settings: RoomSettings,
    customStartingBalance?: number
  ) => void;
  onJoinRoom: (
    code: string,
    playerName: string,
    customStartingBalance?: number
  ) => void;
}

const BALANCE_PRESETS = [500, 1000, 2500, 5000];
const MIN_BET_OPTIONS = [10, 25, 50, 100];

function extractRoomCode(input: string): string {
  const trimmed = input.trim();
  try {
    if (
      trimmed.includes('http://') ||
      trimmed.includes('https://') ||
      trimmed.includes('room=')
    ) {
      const url = new URL(
        trimmed.startsWith('http')
          ? trimmed
          : `https://x.local/${trimmed.replace(/^\/+/, '')}`
      );
      const param = url.searchParams.get('room');
      if (param) return param.trim().toUpperCase();
    }
  } catch {
    // Fallback to raw cleaning
  }
  return trimmed
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 10);
}

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  initialRoomCode,
  connected,
  joining,
  error,
  onClearError,
  onOpenUserMenu,
  onPreviewRoom,
  onCreateRoom,
  onJoinRoom,
}) => {
  const { user, profile } = useFirebaseAuth();

  const [mode, setMode] = useState<'create' | 'join'>(
    initialRoomCode ? 'join' : 'create'
  );
  const [playerName, setPlayerName] = useState(() => {
    if (typeof window === 'undefined') return '';
    return window.localStorage.getItem('salon21_player_name') || '';
  });
  const [formError, setFormError] = useState<string | null>(null);

  // Create settings
  const [startingBalance, setStartingBalance] = useState<number>(1000);
  const [minBet, setMinBet] = useState<number>(25);
  const [maxPlayers, setMaxPlayers] = useState<number>(3);
  const [deckCount, setDeckCount] = useState<number>(6);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [dealerRule, setDealerRule] = useState<DealerRule>('S17');
  const [allowSideBets, setAllowSideBets] = useState(true);
  const [allowInsurance, setAllowInsurance] = useState(true);
  const [allowSurrender, setAllowSurrender] = useState(true);

  // Join settings
  const [roomInput, setRoomInput] = useState<string>(initialRoomCode || '');
  const [joinCustomBalance, setJoinCustomBalance] = useState<string>('');
  const [preview, setPreview] = useState<RoomPreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [muted, setMuted] = useState(() => soundFX.isMuted());

  useEffect(() => {
    return soundFX.subscribeMute(setMuted);
  }, []);

  useEffect(() => {
    if (profile?.displayName && !playerName.trim()) {
      setPlayerName(profile.displayName);
    }
  }, [profile?.displayName, playerName]);

  useEffect(() => {
    if (initialRoomCode) {
      setMode('join');
      setRoomInput(initialRoomCode);
    }
  }, [initialRoomCode]);

  const normalizedJoinCode = extractRoomCode(roomInput);

  useEffect(() => {
    if (mode !== 'join' || !connected || normalizedJoinCode.length < 4) {
      setPreview(null);
      return;
    }

    let cancelled = false;
    setPreviewLoading(true);
    onPreviewRoom(normalizedJoinCode)
      .then((data) => {
        if (cancelled) return;
        setPreview(data);
        if (data && !joinCustomBalance) {
          setJoinCustomBalance(String(data.settings.startingBalance));
        }
      })
      .catch(() => {
        if (!cancelled) setPreview(null);
      })
      .finally(() => {
        if (!cancelled) setPreviewLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [connected, mode, normalizedJoinCode, onPreviewRoom]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    onClearError();

    const trimmedName = playerName.trim();
    if (!trimmedName) {
      setFormError('Entrez votre pseudo pour vous asseoir à la table.');
      return;
    }

    try {
      window.localStorage.setItem('salon21_player_name', trimmedName);
    } catch {
      // Ignore
    }

    if (mode === 'create') {
      const safeBalance = Math.max(
        100,
        Math.min(1_000_000, Math.floor(startingBalance) || 1000)
      );
      const safeMinBet = Math.max(5, Math.min(safeBalance, minBet));
      onCreateRoom(
        trimmedName,
        {
          startingBalance: safeBalance,
          minBet: safeMinBet,
          maxPlayers,
          deckCount,
          dealerRule,
          allowSideBets,
          allowInsurance,
          allowSurrender,
        },
        safeBalance
      );
    } else {
      if (normalizedJoinCode.length < 4) {
        setFormError(
          "Collez le lien d'invitation ou saisissez le code de la table."
        );
        return;
      }
      const parsedCustom = Number(joinCustomBalance);
      const customBalance =
        Number.isFinite(parsedCustom) && parsedCustom >= 100
          ? Math.floor(parsedCustom)
          : undefined;
      onJoinRoom(normalizedJoinCode, trimmedName, customBalance);
    }
  };

  const activeError = formError || error;
  const submitDisabled = !connected || joining;

  return (
    <div className="relative min-h-dvh w-full overflow-x-clip flex flex-col justify-between">
      <div
        className="fixed inset-0 bg-cover bg-center pointer-events-none"
        style={{
          backgroundImage:
            "url('/src/assets/images/game_card_table_felt_1797193047876.jpg')",
        }}
        aria-hidden="true"
      />
      <div
        className="fixed inset-0 bg-gradient-to-b from-[#061A14]/82 via-[#061A14]/75 to-[#05140F]/95 pointer-events-none"
        aria-hidden="true"
      />

      <header className="relative z-10 flex items-center justify-between gap-2 sm:gap-4 px-4 sm:px-8 py-3 sm:py-4 max-w-6xl w-full mx-auto">
        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          <SalonEmblem className="w-8 h-8 sm:w-9 sm:h-9" />
          <span className="font-display text-lg font-bold tracking-tight text-[#FFFDF8] whitespace-nowrap">
            Albanian Caz
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setMuted(soundFX.toggleMuted())}
            aria-label={muted ? 'Activer le son' : 'Couper le son'}
            aria-pressed={muted}
            className={`min-w-[40px] min-h-[40px] px-2.5 flex items-center justify-center rounded-lg border text-xs font-semibold cursor-pointer ${
              muted
                ? 'border-red-400/35 bg-red-950/40 text-red-200 hover:bg-red-950/60'
                : 'border-white/12 bg-white/5 hover:bg-white/10 text-[#D6E3DC]'
            }`}
          >
            {muted ? (
              <VolumeX className="w-4 h-4" />
            ) : (
              <Volume2 className="w-4 h-4 text-[#E5C158]" />
            )}
          </button>
          <button
            type="button"
            onClick={onOpenUserMenu}
            aria-label="Ouvrir le menu utilisateur et statistiques"
            className="min-h-[40px] px-3 rounded-lg bg-[#144333] hover:bg-[#19533F] border border-[#D4AF37]/35 text-[#FFF8E1] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <UserIcon className="w-3.5 h-3.5 text-[#E5C158]" />
            <span>
              {user && profile ? profile.displayName : 'Compte & Stats'}
            </span>
          </button>
          <PWAInstallButton />
        </div>
      </header>

      <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-8 py-3 sm:py-6">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-12 items-center">
          {/* Left Hero Showcase */}
          <section className="lg:col-span-6 space-y-2.5 sm:space-y-5 text-center lg:text-left">
            <div className="flex items-center justify-center lg:justify-start gap-2 text-xs font-semibold text-[#D4AF37] flex-wrap">
              <span>Le Triangle</span>
              <span aria-hidden="true">·</span>
              <span>Viti · Prishtinë · Ferizaj</span>
            </div>

            <h1
              className="font-display text-3xl sm:text-5xl font-bold text-[#FFFDF8] tracking-tight leading-[1.1]"
              style={{ textWrap: 'balance' }}
            >
              La table d'Aldion, Endi &amp; Leart.
            </h1>

            <p className="text-sm sm:text-base text-[#D6E3DC] max-w-lg mx-auto lg:mx-0 leading-relaxed">
              Blackjack complet entre nous sans vrai argent : mises annexes (Paire Parfaite &amp; 21+3), assurance, abandon et statistiques sauvegardées.
            </p>

            <div className="hidden sm:flex items-center justify-center lg:justify-start pt-2">
              <div className="inline-flex items-center p-4 rounded-2xl bg-[#0B241C]/80 border border-[#D4AF37]/25 shadow-xl">
                <div className="flex items-center">
                  <PlayingCard
                    card={{ suit: 'spades', rank: 'A' }}
                    index={0}
                    compact
                  />
                  <PlayingCard
                    card={{ suit: 'hearts', rank: 'K' }}
                    index={1}
                    compact
                  />
                </div>
                <div className="ml-5 text-left">
                  <div className="font-display text-xl font-bold text-[#E5C158] tabular-nums">
                    Blackjack · Side Bets
                  </div>
                  <div className="text-xs text-[#A7BDB3] mt-0.5">
                    3:2 · Paire Parfaite 25:1 · 21+3 jusqu'à 100:1
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Right Setup Form Card */}
          <section className="lg:col-span-6">
            <div className="rounded-2xl bg-[#0A221A]/95 border border-[#D4AF37]/30 shadow-2xl p-5 sm:p-7">
              <div
                className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#061712] border border-white/10"
                role="tablist"
                aria-label="Créer ou rejoindre une table"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'create'}
                  onClick={() => {
                    setMode('create');
                    setFormError(null);
                    onClearError();
                  }}
                  className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    mode === 'create'
                      ? 'bg-[#144333] text-[#FFFDF8] shadow-sm'
                      : 'text-[#9BB5AA] hover:text-white'
                  }`}
                >
                  Créer une table
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'join'}
                  onClick={() => {
                    setMode('join');
                    setFormError(null);
                    onClearError();
                  }}
                  className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    mode === 'join'
                      ? 'bg-[#144333] text-[#FFFDF8] shadow-sm'
                      : 'text-[#9BB5AA] hover:text-white'
                  }`}
                >
                  Rejoindre par lien
                </button>
              </div>

              <form onSubmit={handleSubmit} className="mt-4 sm:mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="player-name-input"
                    className="block text-xs font-semibold text-[#D6E3DC] mb-1.5"
                  >
                    Qui joue ?
                  </label>
                  <div className="grid grid-cols-3 gap-2 mb-2">
                    {[
                      { name: 'Leart', city: 'Viti' },
                      { name: 'Endi', city: 'Prishtinë' },
                      { name: 'Aldion', city: 'Ferizaj' },
                    ].map((member) => {
                      const active =
                        playerName.trim().toLowerCase() ===
                        member.name.toLowerCase();
                      return (
                        <button
                          key={member.name}
                          type="button"
                          onClick={() => setPlayerName(member.name)}
                          className={`min-h-[44px] rounded-xl px-2 py-1.5 border text-center cursor-pointer ${
                            active
                              ? 'bg-[#D4AF37] text-[#071D15] border-[#D4AF37]'
                              : 'bg-[#061712] text-[#FFFDF8] border-white/12 hover:border-[#D4AF37]/50'
                          }`}
                        >
                          <div className="text-xs font-bold leading-tight">
                            {member.name}
                          </div>
                          <div
                            className={`text-[10px] leading-tight mt-0.5 ${
                              active
                                ? 'text-[#071D15]/80 font-semibold'
                                : 'text-[#8DA99D]'
                            }`}
                          >
                            {member.city}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <input
                    id="player-name-input"
                    type="text"
                    maxLength={20}
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    placeholder="Ou saisissez un autre pseudo..."
                    className="w-full min-h-[46px] rounded-xl bg-[#061712] border border-white/15 px-3.5 text-base sm:text-sm text-white placeholder:text-[#6C887D] focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>

                {mode === 'create' ? (
                  <>
                    <div>
                      <label
                        htmlFor="starting-balance-input"
                        className="block text-xs font-semibold text-[#D6E3DC] mb-1.5"
                      >
                        Solde initial (jetons simulés)
                      </label>
                      <div className="grid grid-cols-4 gap-2 mb-2">
                        {BALANCE_PRESETS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setStartingBalance(preset)}
                            className={`min-h-[40px] rounded-lg text-xs font-mono-num font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                              startingBalance === preset
                                ? 'bg-[#D4AF37] text-[#071D15] border-[#D4AF37]'
                                : 'bg-[#061712] text-[#D6E3DC] border-white/10 hover:border-[#D4AF37]/50'
                            }`}
                          >
                            {preset.toLocaleString('fr-FR')}
                          </button>
                        ))}
                      </div>
                      <input
                        id="starting-balance-input"
                        type="number"
                        inputMode="numeric"
                        min={100}
                        max={1000000}
                        step={50}
                        value={startingBalance}
                        onChange={(e) =>
                          setStartingBalance(Number(e.target.value))
                        }
                        className="w-full min-h-[44px] rounded-xl bg-[#061712] border border-white/15 px-3.5 text-base sm:text-sm font-mono-num text-white focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="min-bet-select"
                          className="block text-xs font-semibold text-[#D6E3DC] mb-1.5"
                        >
                          Mise minimale
                        </label>
                        <select
                          id="min-bet-select"
                          value={minBet}
                          onChange={(e) => setMinBet(Number(e.target.value))}
                          className="w-full min-h-[44px] rounded-xl bg-[#061712] border border-white/15 px-3 text-base sm:text-sm font-mono-num text-white focus:outline-none focus:border-[#D4AF37]"
                        >
                          {MIN_BET_OPTIONS.map((v) => (
                            <option key={v} value={v}>
                              {v} jetons
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="max-players-select"
                          className="block text-xs font-semibold text-[#D6E3DC] mb-1.5"
                        >
                          Joueurs à table
                        </label>
                        <select
                          id="max-players-select"
                          value={maxPlayers}
                          onChange={(e) =>
                            setMaxPlayers(Number(e.target.value))
                          }
                          className="w-full min-h-[44px] rounded-xl bg-[#061712] border border-white/15 px-3 text-base sm:text-sm text-white focus:outline-none focus:border-[#D4AF37]"
                        >
                          <option value={2}>2 joueurs</option>
                          <option value={3}>3 · Le Triangle</option>
                          <option value={4}>4 joueurs</option>
                        </select>
                      </div>
                    </div>

                    <div className="border-t border-white/10 pt-2">
                      <button
                        type="button"
                        aria-expanded={showAdvanced}
                        onClick={() => setShowAdvanced((v) => !v)}
                        className="w-full flex items-center justify-between text-xs font-semibold text-[#E5C158] py-1.5 cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          Options casino (Side Bets, S17/H17, Abandon)
                        </span>
                        <span>{showAdvanced ? 'Masquer' : 'Configurer'}</span>
                      </button>

                      {showAdvanced && (
                        <div className="mt-2.5 space-y-3 rounded-xl bg-[#061712] border border-white/10 p-3.5 text-xs">
                          <div className="grid grid-cols-2 gap-2.5">
                            <div>
                              <label
                                htmlFor="deck-count-select"
                                className="block text-[11px] text-[#9BB5AA] mb-1"
                              >
                                Sabot
                              </label>
                              <select
                                id="deck-count-select"
                                value={deckCount}
                                onChange={(e) =>
                                  setDeckCount(Number(e.target.value))
                                }
                                className="w-full min-h-[40px] rounded-lg bg-[#0B241C] border border-white/15 px-2.5 text-xs text-white"
                              >
                                <option value={1}>1 jeu (52)</option>
                                <option value={4}>4 jeux (208)</option>
                                <option value={6}>6 jeux (312)</option>
                              </select>
                            </div>
                            <div>
                              <label
                                htmlFor="dealer-rule-select"
                                className="block text-[11px] text-[#9BB5AA] mb-1"
                              >
                                Croupier sur 17
                              </label>
                              <select
                                id="dealer-rule-select"
                                value={dealerRule}
                                onChange={(e) =>
                                  setDealerRule(e.target.value as DealerRule)
                                }
                                className="w-full min-h-[40px] rounded-lg bg-[#0B241C] border border-white/15 px-2.5 text-xs text-white"
                              >
                                <option value="S17">Reste (S17)</option>
                                <option value="H17">Tire souple (H17)</option>
                              </select>
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-2">
                            <button
                              type="button"
                              aria-pressed={allowSideBets}
                              onClick={() => setAllowSideBets((v) => !v)}
                              className={`min-h-[38px] rounded-lg border px-2 font-semibold cursor-pointer ${
                                allowSideBets
                                  ? 'bg-[#144333] border-[#D4AF37]/60 text-[#FFFDF8]'
                                  : 'bg-[#0B241C] border-white/10 text-[#8DA99D]'
                              }`}
                            >
                              Side Bets
                            </button>
                            <button
                              type="button"
                              aria-pressed={allowInsurance}
                              onClick={() => setAllowInsurance((v) => !v)}
                              className={`min-h-[38px] rounded-lg border px-2 font-semibold cursor-pointer ${
                                allowInsurance
                                  ? 'bg-[#144333] border-[#D4AF37]/60 text-[#FFFDF8]'
                                  : 'bg-[#0B241C] border-white/10 text-[#8DA99D]'
                              }`}
                            >
                              Assurance
                            </button>
                            <button
                              type="button"
                              aria-pressed={allowSurrender}
                              onClick={() => setAllowSurrender((v) => !v)}
                              className={`min-h-[38px] rounded-lg border px-2 font-semibold cursor-pointer ${
                                allowSurrender
                                  ? 'bg-[#144333] border-[#D4AF37]/60 text-[#FFFDF8]'
                                  : 'bg-[#0B241C] border-white/10 text-[#8DA99D]'
                              }`}
                            >
                              Abandon
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <label
                        htmlFor="room-code-input"
                        className="block text-xs font-semibold text-[#D6E3DC] mb-1.5"
                      >
                        Lien d'invitation ou code de table
                      </label>
                      <div className="relative">
                        <Link2 className="w-4 h-4 text-[#8DA99D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="room-code-input"
                          type="text"
                          value={roomInput}
                          onChange={(e) => setRoomInput(e.target.value)}
                          placeholder="Collez le lien ou entrez le code (ex : A4K9P2)"
                          className="w-full min-h-[46px] rounded-xl bg-[#061712] border border-white/15 pl-10 pr-3.5 text-base sm:text-sm font-mono-num text-white placeholder:text-[#6C887D] focus:outline-none focus:border-[#D4AF37]"
                        />
                      </div>
                    </div>

                    {previewLoading && (
                      <p className="text-xs text-[#9BB5AA]">
                        Recherche de la table {normalizedJoinCode}...
                      </p>
                    )}

                    {preview && (
                      <div className="rounded-xl bg-[#061712] border border-[#D4AF37]/25 p-3.5 text-xs text-[#D6E3DC] space-y-1.5">
                        <div className="flex items-center justify-between font-semibold text-[#FFFDF8]">
                          <span className="inline-flex items-center gap-1.5">
                            <Users className="w-3.5 h-3.5 text-[#E5C158]" />
                            Table {preview.code} trouvée
                          </span>
                          <span className="font-mono-num text-[#E5C158]">
                            {preview.playerCount}/{preview.settings.maxPlayers} places
                          </span>
                        </div>
                        <div className="text-[#9BB5AA]">
                          Solde suggéré :{' '}
                          {preview.settings.startingBalance.toLocaleString(
                            'fr-FR'
                          )}{' '}
                          jetons · Mise min : {preview.settings.minBet}
                        </div>
                        {preview.players.length > 0 && (
                          <div className="text-[#B8CCC3]">
                            Déjà assis :{' '}
                            {preview.players.map((p) => p.name).join(', ')}
                          </div>
                        )}
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="join-balance-input"
                        className="block text-xs font-semibold text-[#D6E3DC] mb-1.5"
                      >
                        Votre solde de départ (optionnel)
                      </label>
                      <input
                        id="join-balance-input"
                        type="number"
                        inputMode="numeric"
                        min={100}
                        max={1000000}
                        step={50}
                        value={joinCustomBalance}
                        onChange={(e) => setJoinCustomBalance(e.target.value)}
                        placeholder={
                          preview
                            ? `${preview.settings.startingBalance} (défaut de la table)`
                            : 'Par défaut celui de la table'
                        }
                        className="w-full min-h-[44px] rounded-xl bg-[#061712] border border-white/15 px-3.5 text-base sm:text-sm font-mono-num text-white placeholder:text-[#6C887D] focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>
                  </>
                )}

                {activeError && (
                  <div
                    role="alert"
                    className="rounded-xl bg-red-950/70 border border-red-400/40 px-3.5 py-2.5 text-xs font-medium text-red-200"
                  >
                    {activeError}
                  </div>
                )}

                <button
                  type="submit"
                  data-start="true"
                  disabled={submitDisabled}
                  className="w-full min-h-[50px] rounded-xl bg-[#D4AF37] hover:bg-[#E2BF4E] disabled:opacity-60 text-[#071D15] font-bold text-sm flex items-center justify-center gap-2 shadow-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  {!connected
                    ? 'Initialisation...'
                    : joining
                    ? 'Connexion à la table...'
                    : mode === 'create'
                    ? 'Ouvrir la table du Triangle'
                    : 'Rejoindre la table'}
                  {connected && !joining && <ArrowRight className="w-4 h-4" />}
                </button>
              </form>
            </div>
          </section>
        </div>
      </main>

      <footer className="relative z-10 px-5 py-3 text-center text-xs text-[#88A397]">
        Aldion · Endi · Leart — Triangle Viti, Prishtinë &amp; Ferizaj · Jetons 100 % simulés
      </footer>
    </div>
  );
};
