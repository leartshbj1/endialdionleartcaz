import React from 'react';
import { X } from 'lucide-react';
import type { RoomSettings } from '../shared/types';

interface RulesModalProps {
  open: boolean;
  onClose: () => void;
  settings: Required<RoomSettings>;
}

export const RulesModal: React.FC<RulesModalProps> = ({
  open,
  onClose,
  settings,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rules-modal-title"
    >
      <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl bg-[#0B241C] border border-[#D4AF37]/30 p-5 sm:p-6 text-[#F5F2EB] shadow-2xl">
        <div className="flex items-center justify-between gap-4">
          <h2 id="rules-modal-title" className="font-display text-xl font-semibold">
            Règles &amp; Gains d'Albanian Caz
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer les règles"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[#A7BDB3] hover:text-white hover:bg-white/5 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-4 space-y-3.5 text-xs sm:text-sm text-[#D6E3DC] leading-relaxed">
          <p>
            Partie privée avec <strong>jetons 100 % simulés</strong> (aucun argent réel).
          </p>

          <ul className="space-y-2 border-t border-white/10 pt-3">
            <li>
              <strong className="text-[#FFFDF8]">Blackjack (As + 10/Figure) :</strong> Paie <strong>3 pour 2</strong> (mise rendue + 1,5×).
            </li>
            <li>
              <strong className="text-[#FFFDF8]">Croupier ({settings.dealerRule}) :</strong>{' '}
              {settings.dealerRule === 'H17'
                ? 'Tire à 16 ou moins et sur 17 souple (As+6).'
                : "Tire à 16 ou moins et s'arrête obligatoirement à 17."}
            </li>
            <li>
              <strong className="text-[#FFFDF8]">Actions :</strong> Tirer, Rester, Doubler (×2 sur 2 cartes), Séparer (paire){settings.allowSurrender ? ', Abandonner (récupère 50 % sur 2 cartes)' : ''}.
            </li>
            {settings.allowInsurance && (
              <li>
                <strong className="text-[#FFFDF8]">Assurance :</strong> Proposée si le croupier montre un As (coût 1/2 mise, paie <strong>2 pour 1</strong>).
              </li>
            )}
          </ul>

          {settings.allowSideBets && (
            <div className="border-t border-white/10 pt-3 space-y-2">
              <div className="font-semibold text-[#E5C158]">
                Side Bets (réglés dès la distribution)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl bg-[#071913] border border-white/10 p-3 space-y-1">
                  <div className="font-bold text-[#FFFDF8]">Paire Parfaite</div>
                  <div className="flex justify-between">
                    <span>Paire parfaite (même couleur)</span>
                    <span className="font-mono-num text-[#E5C158]">25:1</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Paire colorée</span>
                    <span className="font-mono-num text-[#E5C158]">12:1</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Paire mixte</span>
                    <span className="font-mono-num text-[#E5C158]">6:1</span>
                  </div>
                </div>

                <div className="rounded-xl bg-[#071913] border border-white/10 p-3 space-y-1">
                  <div className="font-bold text-[#FFFDF8]">21+3 (2 cartes + croupier)</div>
                  <div className="flex justify-between">
                    <span>Brelan assorti</span>
                    <span className="font-mono-num text-[#E5C158]">100:1</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Quinte Flush</span>
                    <span className="font-mono-num text-[#E5C158]">40:1</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Brelan</span>
                    <span className="font-mono-num text-[#E5C158]">30:1</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Suite / Couleur</span>
                    <span className="font-mono-num text-[#E5C158]">10:1 / 5:1</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          <p className="text-xs text-[#9BB5AA] border-t border-white/10 pt-3">
            Sabot de {settings.deckCount} jeu{settings.deckCount > 1 ? 'x' : ''} · Mise min {settings.minBet} jetons ·{' '}
            {settings.allowSideBets ? 'Side Bets actifs' : 'Sans Side Bets'}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full min-h-[44px] rounded-xl bg-[#D4AF37] hover:bg-[#E2BF4E] text-[#071D15] font-semibold text-sm transition-colors cursor-pointer"
        >
          Retour à la table
        </button>
      </div>
    </div>
  );
};
