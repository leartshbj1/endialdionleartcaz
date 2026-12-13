import React from 'react';
import type { Card, Suit } from '../shared/types';

interface PlayingCardProps {
  card: Card;
  index?: number;
  total?: number;
  compact?: boolean;
  fan?: boolean;
}

const SUIT_SYMBOL: Record<Suit, string> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
};

const SUIT_LABEL: Record<Suit, string> = {
  spades: 'pique',
  hearts: 'cœur',
  diamonds: 'carreau',
  clubs: 'trèfle',
};

export const PlayingCard: React.FC<PlayingCardProps> = ({
  card,
  index = 0,
  total = 2,
  compact = false,
  fan = false,
}) => {
  const sizeClasses = compact
    ? 'w-[60px] h-[86px] sm:w-[70px] sm:h-[100px] rounded-lg'
    : 'w-[74px] h-[106px] sm:w-[88px] sm:h-[126px] rounded-xl';

  // Keep every card 100% legible with zero overlap on <=3 cards, gentle overlap only on 4+
  const overlapPx =
    index === 0
      ? 0
      : compact
      ? total >= 5
        ? -14
        : total === 4
        ? -6
        : 4
      : total >= 5
      ? -16
      : total === 4
      ? -8
      : 6;

  const fanDeg =
    fan && total > 1
      ? (index - (total - 1) / 2) * (total >= 4 ? 2.2 : 3)
      : 0;
  const fanDropPx =
    fan && total > 2 ? Math.abs(index - (total - 1) / 2) * 1.8 : 0;

  const cardStyle: React.CSSProperties = {
    marginLeft: `${overlapPx}px`,
    transform: fan
      ? `rotate(${fanDeg}deg) translateY(${fanDropPx}px)`
      : undefined,
    zIndex: index + 1,
  };

  if (card.hidden) {
    return (
      <div
        className={`${sizeClasses} relative shrink-0 select-none bg-[#0A3326] border-2 border-[#D4AF37]/80 shadow-[0_8px_20px_rgba(0,0,0,0.48)] animate-card-deal overflow-hidden flex items-center justify-center`}
        style={cardStyle}
        aria-label="Carte cachée"
      >
        <div className="w-[82%] h-[84%] rounded-md border border-[#D4AF37]/50 bg-[radial-gradient(circle_at_center,_rgba(212,175,55,0.26)_0%,_rgba(7,31,23,0.92)_76%)] flex items-center justify-center">
          <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full border border-[#D4AF37]/45 flex items-center justify-center bg-[#08241A]/75">
            <span className="font-display text-sm sm:text-base font-bold text-[#E5C158] tracking-tight">
              21
            </span>
          </div>
        </div>
      </div>
    );
  }

  const isRed = card.suit === 'hearts' || card.suit === 'diamonds';
  const symbol = SUIT_SYMBOL[card.suit];
  const colorClass = isRed ? 'text-[#C81E1E]' : 'text-[#111827]';
  const isFace = card.rank === 'J' || card.rank === 'Q' || card.rank === 'K';
  const isAce = card.rank === 'A';

  return (
    <div
      className={`${sizeClasses} relative shrink-0 select-none bg-[#FFFDF8] border border-[#DFD5C0] shadow-[0_8px_20px_rgba(0,0,0,0.45)] animate-card-deal flex flex-col justify-between p-1.5 sm:p-2`}
      style={cardStyle}
      aria-label={`${card.rank} de ${SUIT_LABEL[card.suit]}`}
    >
      {/* Subtle linen inner card frame */}
      <div
        className="pointer-events-none absolute inset-[3px] rounded-[inherit] border border-[#ECE4D2]/85"
        aria-hidden="true"
      />

      {/* Top-left corner index (always clear and unobstructed) */}
      <div
        className={`relative z-10 flex flex-col items-center leading-none w-fit ${colorClass}`}
      >
        <span
          className={`font-display font-extrabold tracking-tight ${
            compact
              ? 'text-sm sm:text-base'
              : 'text-base sm:text-[19px]'
          }`}
        >
          {card.rank}
        </span>
        <span
          className={`leading-none mt-0.5 ${
            compact ? 'text-xs sm:text-sm' : 'text-sm sm:text-base'
          }`}
        >
          {symbol}
        </span>
      </div>

      {/* Center pip or face emblem */}
      <div
        className={`absolute inset-0 flex items-center justify-center pointer-events-none ${colorClass}`}
      >
        {isFace ? (
          <div
            className={`flex flex-col items-center justify-center rounded-md border ${
              isRed
                ? 'border-[#C81E1E]/25 bg-[#FEF2F2]/70'
                : 'border-[#111827]/15 bg-[#F8FAFC]/80'
            } ${compact ? 'w-7 h-9' : 'w-9 h-12 sm:w-11 sm:h-14'}`}
          >
            <span
              className={`font-display font-bold leading-none ${
                compact ? 'text-sm' : 'text-base sm:text-xl'
              }`}
            >
              {card.rank}
            </span>
            <span
              className={`leading-none mt-0.5 ${
                compact ? 'text-xs' : 'text-sm sm:text-base'
              }`}
            >
              {symbol}
            </span>
          </div>
        ) : (
          <span
            className={
              isAce
                ? compact
                  ? 'text-[30px] sm:text-[34px]'
                  : 'text-[36px] sm:text-[42px]'
                : compact
                ? 'text-[24px] sm:text-[28px] opacity-90'
                : 'text-[30px] sm:text-[36px] opacity-90'
            }
          >
            {symbol}
          </span>
        )}
      </div>

      {/* Bottom-right corner index */}
      <div
        className={`relative z-10 flex flex-col items-center leading-none w-fit self-end rotate-180 ${colorClass}`}
        aria-hidden="true"
      >
        <span
          className={`font-display font-extrabold tracking-tight ${
            compact
              ? 'text-sm sm:text-base'
              : 'text-base sm:text-[19px]'
          }`}
        >
          {card.rank}
        </span>
        <span
          className={`leading-none mt-0.5 ${
            compact ? 'text-xs sm:text-sm' : 'text-sm sm:text-base'
          }`}
        >
          {symbol}
        </span>
      </div>
    </div>
  );
};
