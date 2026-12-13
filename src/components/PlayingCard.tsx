import React from 'react';
import type { Card, Suit } from '../shared/types';

interface PlayingCardProps {
  card: Card;
  index?: number;
  compact?: boolean;
}

const SUIT_SYMBOL: Record<Suit, string> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
};

export const PlayingCard: React.FC<PlayingCardProps> = ({
  card,
  index = 0,
  compact = false,
}) => {
  const sizeClasses = compact
    ? 'w-14 h-20 rounded-lg'
    : 'w-16 h-24 sm:w-[74px] sm:h-[106px] rounded-xl';

  if (card.hidden) {
    return (
      <div
        className={`${sizeClasses} relative shrink-0 select-none bg-[#0A3124] border-2 border-[#D4AF37]/70 shadow-lg animate-card-deal overflow-hidden flex items-center justify-center`}
        style={{
          marginLeft: index > 0 ? (compact ? '-18px' : '-22px') : '0px',
        }}
        aria-label="Carte cachée"
      >
        <div className="w-[82%] h-[84%] rounded-md border border-[#D4AF37]/45 bg-[radial-gradient(circle_at_center,_rgba(212,175,55,0.22)_0%,_rgba(7,31,23,0.9)_75%)] flex items-center justify-center">
          <span className="font-display text-sm font-bold text-[#E5C158] tracking-tight">
            21
          </span>
        </div>
      </div>
    );
  }

  const isRed = card.suit === 'hearts' || card.suit === 'diamonds';
  const symbol = SUIT_SYMBOL[card.suit];
  const colorClass = isRed ? 'text-[#B91C1C]' : 'text-[#111827]';

  return (
    <div
      className={`${sizeClasses} relative shrink-0 select-none bg-[#FFFDF8] border border-[#E6DFD0] shadow-[0_6px_18px_rgba(0,0,0,0.42)] animate-card-deal flex flex-col justify-between p-1.5 sm:p-2`}
      style={{
        marginLeft: index > 0 ? (compact ? '-18px' : '-22px') : '0px',
      }}
      aria-label={`${card.rank} de ${card.suit}`}
    >
      <div className={`flex flex-col items-center leading-none w-fit ${colorClass}`}>
        <span className="font-display text-sm sm:text-base font-bold tracking-tight">
          {card.rank}
        </span>
        <span className="text-xs sm:text-sm leading-none mt-0.5">{symbol}</span>
      </div>

      <div
        className={`absolute inset-0 flex items-center justify-center pointer-events-none ${colorClass}`}
      >
        <span className={compact ? 'text-xl opacity-85' : 'text-2xl sm:text-[28px] opacity-85'}>
          {symbol}
        </span>
      </div>

      <div
        className={`flex flex-col items-center leading-none w-fit self-end rotate-180 ${colorClass}`}
        aria-hidden="true"
      >
        <span className="font-display text-sm sm:text-base font-bold tracking-tight">
          {card.rank}
        </span>
        <span className="text-xs sm:text-sm leading-none mt-0.5">{symbol}</span>
      </div>
    </div>
  );
};
