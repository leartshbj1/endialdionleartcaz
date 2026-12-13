import React from 'react';
import { X } from 'lucide-react';

interface RulesModalProps {
  open: boolean;
  onClose: () => void;
  minBet: number;
  deckCount: number;
}

export const RulesModal: React.FC<RulesModalProps> = ({
  open,
  onClose,
  minBet,
  deckCount,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rules-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#0B241C] border border-[#D4AF37]/30 p-6 text-[#F5F2EB] shadow-2xl">
        <div className="flex items-center justify-between gap-4">
          <h2 id="rules-modal-title" className="font-display text-xl font-semibold">
            Règles du Salon 21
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

        <div className="mt-4 space-y-3 text-sm text-[#D6E3DC] leading-relaxed">
          <p>
            Partie amicale avec <strong>jetons simulés uniquement</strong> (aucun argent réel).
          </p>
          <ul className="space-y-2 border-t border-white/10 pt-3">
            <li>
              <strong className="text-[#FFFDF8]">Objectif :</strong> Approcher 21 sans dépasser, et battre la main du croupier.
            </li>
            <li>
              <strong className="text-[#FFFDF8]">Blackjack (As + 10/Figure) :</strong> Paie <strong>3 pour 2</strong> (mise rendue + 1,5× de gain).
            </li>
            <li>
              <strong className="text-[#FFFDF8]">Croupier :</strong> Tire à 16 ou moins et s'arrête obligatoirement à 17.
            </li>
            <li>
              <strong className="text-[#FFFDF8]">Doubler / Séparer :</strong> Doublez votre mise sur 2 cartes, ou séparez une paire de même valeur.
            </li>
          </ul>
          <p className="text-xs text-[#9BB5AA] border-t border-white/10 pt-3">
            Table configurée · Sabot de {deckCount} jeu{deckCount > 1 ? 'x' : ''} · Mise minimale {minBet} jetons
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
