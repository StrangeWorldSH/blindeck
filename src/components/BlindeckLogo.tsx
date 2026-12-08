import React from 'react';

interface BlindeckLogoProps {
  size?: 'sm' | 'md' | 'lg';
  theme?: 'light' | 'dark';
  showWordmark?: boolean;
}

export const BlindeckLogo: React.FC<BlindeckLogoProps> = ({
  size = 'md',
  theme = 'light',
  showWordmark = true,
}) => {
  const iconDims =
    size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-11 h-11' : 'w-9 h-9';
  const textSize =
    size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';
  const textColor = theme === 'dark' ? 'text-white' : 'text-slate-900';

  return (
    <div className="inline-flex items-center gap-2.5 shrink-0">
      <svg
        viewBox="0 0 64 64"
        fill="none"
        className={`${iconDims} shrink-0`}
        aria-hidden="true"
      >
        <rect
          width="64"
          height="64"
          rx="16"
          fill={theme === 'dark' ? '#1E293B' : '#0F172A'}
        />
        <rect x="14" y="12" width="28" height="34" rx="6" fill="#3B82F6" opacity="0.45" />
        <rect x="19" y="16" width="28" height="34" rx="6" fill="#1D4ED8" />
        <path
          d="M27 25h7.5c3.2 0 5.5 1.8 5.5 4.4 0 1.8-1 3.1-2.6 3.7 2 .6 3.2 2.1 3.2 4.1 0 2.9-2.5 4.8-6 4.8H27V25Zm4.2 6.8h3c1.3 0 2.1-.6 2.1-1.6s-.8-1.6-2.1-1.6h-3v3.2Zm0 6.6h3.4c1.5 0 2.3-.7 2.3-1.8 0-1.1-.8-1.8-2.3-1.8h-3.4v3.6Z"
          fill="#FFFFFF"
        />
      </svg>
      {showWordmark && (
        <span
          className={`${textSize} font-extrabold tracking-tight font-display whitespace-nowrap ${textColor}`}
        >
          Blindeck
        </span>
      )}
    </div>
  );
};
