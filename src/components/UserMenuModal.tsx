import React, { useEffect, useState } from 'react';
import {
  Award,
  Flame,
  History,
  LogIn,
  LogOut,
  Save,
  Sparkles,
  TrendingUp,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useFirebaseAuth } from '../contexts/FirebaseAuthContext';
import type { TriangleMember } from '../services/userProfileService';

interface UserMenuModalProps {
  open: boolean;
  onClose: () => void;
  onSelectName?: (name: string) => void;
}

const TRIANGLE_PROFILES: Array<{
  member: TriangleMember;
  city: string;
}> = [
  { member: 'Leart', city: 'Viti' },
  { member: 'Endi', city: 'Prishtinë' },
  { member: 'Aldion', city: 'Ferizaj' },
  { member: 'Autre', city: 'Le Triangle' },
];

export const UserMenuModal: React.FC<UserMenuModalProps> = ({
  open,
  onClose,
  onSelectName,
}) => {
  const {
    user,
    profile,
    history,
    loadingProfile,
    authError,
    clearAuthError,
    signInWithGoogle,
    logout,
    saveIdentity,
  } = useFirebaseAuth();

  const [tab, setTab] = useState<'stats' | 'history' | 'profile'>('stats');
  const [nameDraft, setNameDraft] = useState('');
  const [memberDraft, setMemberDraft] = useState<TriangleMember>('Leart');
  const [cityDraft, setCityDraft] = useState('Viti');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (profile) {
      setNameDraft(profile.displayName);
      setMemberDraft(profile.triangleMember);
      setCityDraft(profile.city);
    }
  }, [profile]);

  if (!open) return null;

  const winRate =
    profile && profile.handsPlayed > 0
      ? Math.round((profile.handsWon / profile.handsPlayed) * 100)
      : 0;

  const handleSaveIdentity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameDraft.trim()) return;
    setSaving(true);
    try {
      await saveIdentity({
        displayName: nameDraft.trim(),
        triangleMember: memberDraft,
        city: cityDraft.trim() || 'Le Triangle',
      });
      onSelectName?.(nameDraft.trim());
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2000);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-menu-title"
    >
      <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl bg-[#0B241C] border border-[#D4AF37]/35 p-5 sm:p-6 text-[#FFFDF8] shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-full bg-[#144333] border border-[#D4AF37]/40 flex items-center justify-center shrink-0">
              <UserIcon className="w-5 h-5 text-[#E5C158]" />
            </div>
            <div className="min-w-0">
              <h2
                id="user-menu-title"
                className="font-display text-lg sm:text-xl font-bold truncate"
              >
                {profile ? profile.displayName : 'Compte & Statistiques'}
              </h2>
              <p className="text-xs text-[#9BB5AA] truncate">
                {user
                  ? `${profile?.city || 'Le Triangle'} · Synchronisé en base de données`
                  : 'Sauvegardez vos statistiques et votre historique'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le menu utilisateur"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[#A7BDB3] hover:text-white hover:bg-white/5 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {authError && (
          <div
            role="alert"
            className="mt-4 rounded-xl bg-red-950/75 border border-red-400/40 px-3.5 py-2.5 text-xs text-red-200 flex items-center justify-between gap-2"
          >
            <span>{authError}</span>
            <button
              type="button"
              onClick={clearAuthError}
              className="underline font-semibold shrink-0 cursor-pointer"
            >
              OK
            </button>
          </div>
        )}

        {!user ? (
          <div className="mt-5 rounded-2xl bg-[#071913] border border-[#D4AF37]/25 p-5 text-center space-y-4">
            <p className="text-sm text-[#D6E3DC] leading-relaxed">
              Connectez-vous avec Google pour enregistrer automatiquement vos mains gagnées, Blackjacks, Side Bets et votre profil entre vos appareils.
            </p>
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="w-full min-h-[48px] rounded-xl bg-[#D4AF37] hover:bg-[#E2BF4E] text-[#071D15] font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              Connexion avec Google
            </button>
            <p className="text-[11px] text-[#8DA99D]">
              Vous pouvez toujours jouer sans compte, mais vos statistiques ne seront pas conservées en ligne.
            </p>
          </div>
        ) : loadingProfile && !profile ? (
          <div className="py-10 text-center text-sm text-[#A7BDB3]">
            Chargement de vos statistiques...
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div
              className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#061712] border border-white/10"
              role="tablist"
              aria-label="Sections du profil joueur"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'stats'}
                onClick={() => setTab('stats')}
                className={`min-h-[40px] rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  tab === 'stats'
                    ? 'bg-[#144333] text-white'
                    : 'text-[#9BB5AA] hover:text-white'
                }`}
              >
                Statistiques
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'history'}
                onClick={() => setTab('history')}
                className={`min-h-[40px] rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  tab === 'history'
                    ? 'bg-[#144333] text-white'
                    : 'text-[#9BB5AA] hover:text-white'
                }`}
              >
                Historique ({history.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'profile'}
                onClick={() => setTab('profile')}
                className={`min-h-[40px] rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  tab === 'profile'
                    ? 'bg-[#144333] text-white'
                    : 'text-[#9BB5AA] hover:text-white'
                }`}
              >
                Profil
              </button>
            </div>

            {tab === 'stats' && profile && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <div className="rounded-xl bg-[#071913] border border-white/10 p-3">
                    <div className="text-[11px] text-[#9BB5AA] flex items-center gap-1">
                      <TrendingUp className="w-3.5 h-3.5 text-[#E5C158]" />
                      Bilan net
                    </div>
                    <div
                      className={`mt-1 font-mono-num text-lg font-bold ${
                        profile.netProfit >= 0
                          ? 'text-emerald-300'
                          : 'text-red-300'
                      }`}
                    >
                      {profile.netProfit >= 0 ? '+' : ''}
                      {profile.netProfit.toLocaleString('fr-FR')}
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#071913] border border-white/10 p-3">
                    <div className="text-[11px] text-[#9BB5AA] flex items-center gap-1">
                      <Award className="w-3.5 h-3.5 text-[#E5C158]" />
                      Taux victoire
                    </div>
                    <div className="mt-1 font-mono-num text-lg font-bold text-[#FFFDF8]">
                      {winRate}%
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#071913] border border-white/10 p-3 col-span-2 sm:col-span-1">
                    <div className="text-[11px] text-[#9BB5AA] flex items-center gap-1">
                      <Flame className="w-3.5 h-3.5 text-amber-300" />
                      Meilleure série
                    </div>
                    <div className="mt-1 font-mono-num text-lg font-bold text-[#FFFDF8]">
                      {profile.bestStreak} (act. {profile.currentStreak})
                    </div>
                  </div>
                </div>

                <div className="rounded-xl bg-[#071913] border border-white/10 p-3.5 grid grid-cols-2 gap-y-2.5 gap-x-4 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#9BB5AA]">Manches jouées</span>
                    <span className="font-mono-num font-bold">
                      {profile.roundsPlayed}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#9BB5AA]">Mains jouées</span>
                    <span className="font-mono-num font-bold">
                      {profile.handsPlayed}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#9BB5AA]">Mains gagnées</span>
                    <span className="font-mono-num font-bold text-emerald-300">
                      {profile.handsWon}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#9BB5AA]">Blackjacks</span>
                    <span className="font-mono-num font-bold text-[#E5C158]">
                      {profile.blackjacks}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#9BB5AA]">Side Bets gagnés</span>
                    <span className="font-mono-num font-bold text-[#E5C158]">
                      {profile.sideBetsWon}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#9BB5AA]">Plus gros gain</span>
                    <span className="font-mono-num font-bold text-emerald-300">
                      +{profile.biggestWin.toLocaleString('fr-FR')}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#9BB5AA]">Total misé</span>
                    <span className="font-mono-num font-bold">
                      {profile.totalWagered.toLocaleString('fr-FR')}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#9BB5AA]">Abandons / Bust</span>
                    <span className="font-mono-num font-bold">
                      {profile.surrenders} / {profile.busts}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {tab === 'history' && (
              <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                {history.length === 0 ? (
                  <div className="rounded-xl bg-[#071913] border border-white/10 p-6 text-center text-xs text-[#9BB5AA]">
                    <History className="w-5 h-5 mx-auto mb-2 opacity-60" />
                    Aucune manche terminée enregistrée pour le moment.
                  </div>
                ) : (
                  history.map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded-xl bg-[#071913] border border-white/10 p-3 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[#FFFDF8] flex items-center gap-2">
                          <span className="font-mono-num text-[#E5C158]">
                            {entry.roomCode}
                          </span>
                          <span>· Manche {entry.roundNumber}</span>
                          <span>· {entry.outcome}</span>
                        </div>
                        <div className="text-[11px] text-[#8DA99D] truncate mt-0.5">
                          Misé {entry.wagered} · {entry.sideBetSummary}
                        </div>
                      </div>
                      <div
                        className={`font-mono-num font-bold shrink-0 ${
                          entry.net > 0
                            ? 'text-emerald-300'
                            : entry.net < 0
                            ? 'text-red-300'
                            : 'text-[#D6E3DC]'
                        }`}
                      >
                        {entry.net > 0 ? '+' : ''}
                        {entry.net.toLocaleString('fr-FR')}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === 'profile' && (
              <form onSubmit={handleSaveIdentity} className="space-y-3.5">
                <div>
                  <span className="block text-xs font-semibold text-[#D6E3DC] mb-1.5">
                    Rôle dans Le Triangle
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {TRIANGLE_PROFILES.map((tp) => {
                      const selected = memberDraft === tp.member;
                      return (
                        <button
                          key={tp.member}
                          type="button"
                          onClick={() => {
                            setMemberDraft(tp.member);
                            setCityDraft(tp.city);
                            if (tp.member !== 'Autre') {
                              setNameDraft(tp.member);
                            }
                          }}
                          className={`min-h-[42px] rounded-xl px-2 py-1.5 border text-center cursor-pointer ${
                            selected
                              ? 'bg-[#D4AF37] text-[#071D15] border-[#D4AF37] font-bold'
                              : 'bg-[#071913] text-[#FFFDF8] border-white/12'
                          }`}
                        >
                          <div className="text-xs leading-tight">{tp.member}</div>
                          <div
                            className={`text-[10px] ${
                              selected ? 'text-[#071D15]/80' : 'text-[#8DA99D]'
                            }`}
                          >
                            {tp.city}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="profile-display-name"
                      className="block text-xs font-semibold text-[#D6E3DC] mb-1"
                    >
                      Pseudo à table
                    </label>
                    <input
                      id="profile-display-name"
                      type="text"
                      maxLength={24}
                      value={nameDraft}
                      onChange={(e) => setNameDraft(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl bg-[#071913] border border-white/15 px-3 text-base sm:text-sm text-white focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="profile-city"
                      className="block text-xs font-semibold text-[#D6E3DC] mb-1"
                    >
                      Ville
                    </label>
                    <input
                      id="profile-city"
                      type="text"
                      maxLength={24}
                      value={cityDraft}
                      onChange={(e) => setCityDraft(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl bg-[#071913] border border-white/15 px-3 text-base sm:text-sm text-white focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={saving || !nameDraft.trim()}
                  className="w-full min-h-[46px] rounded-xl bg-[#D4AF37] hover:bg-[#E2BF4E] disabled:opacity-50 text-[#071D15] font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {savedNotice ? (
                    <>
                      <Sparkles className="w-4 h-4" />
                      Profil enregistré
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      Enregistrer en base de données
                    </>
                  )}
                </button>
              </form>
            )}

            <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => void logout()}
                className="min-h-[40px] px-3 rounded-lg border border-white/12 bg-white/5 hover:bg-red-950/50 hover:border-red-400/40 text-xs text-[#D6E3DC] hover:text-red-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Se déconnecter
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] px-4 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
