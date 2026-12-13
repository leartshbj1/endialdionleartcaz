import React from 'react';

interface SalonEmblemProps {
  className?: string;
}

export const SalonEmblem: React.FC<SalonEmblemProps> = ({ className = 'w-10 h-10' }) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect
      x="2"
      y="2"
      width="60"
      height="60"
      rx="16"
      fill="#0A3326"
      stroke="#D4AF37"
      strokeWidth="2"
      strokeOpacity="0.6"
    />
    <g transform="translate(32 32)">
      <g transform="rotate(-11) translate(-5 -1)">
        <rect
          x="-11"
          y="-16"
          width="22"
          height="32"
          rx="3"
          fill="#EFECE2"
          stroke="#D4AF37"
          strokeWidth="1.25"
        />
      </g>
      <g transform="rotate(8) translate(4 1)">
        <rect
          x="-11"
          y="-16"
          width="22"
          height="32"
          rx="3"
          fill="#FFFDF8"
          stroke="#D4AF37"
          strokeWidth="1.5"
        />
        <path
          d="M0 -7 C-4 -3 -7 0.5 -7 3.8 C-7 6.2 -5.2 7.8 -3 7.8 C-1.6 7.8 -0.5 7 0 5.8 C0.5 7 1.6 7.8 3 7.8 C5.2 7.8 7 6.2 7 3.8 C7 0.5 4 -3 0 -7 Z"
          fill="#0B3B2B"
        />
        <path d="M-1.8 5.5 L1.8 5.5 L2.6 9.5 L-2.6 9.5 Z" fill="#0B3B2B" />
      </g>
    </g>
  </svg>
);
