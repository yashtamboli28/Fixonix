import React from 'react';

interface SnapXIconProps {
  variant?: 'dark' | 'light' | 'mono-white' | 'mono-navy';
  className?: string;
}

/**
 * The FIXONIX "Snap X" symbol:
 * - Unbroken diagonal stroke: the device and trust
 * - Split diagonal stroke with crisp center gap: precision fault tolerance
 * - Electric Fix Blue (#2B74FF) top-right segment: the fix snapped back in place
 */
export const SnapXIcon: React.FC<SnapXIconProps> = ({
  variant = 'dark',
  className = 'w-8 h-8',
}) => {
  const primaryColor =
    variant === 'dark' || variant === 'mono-white' ? '#FFFFFF' : '#0A1733';
  const fixColor =
    variant === 'mono-white'
      ? '#FFFFFF'
      : variant === 'mono-navy'
      ? '#0A1733'
      : '#2B74FF';

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Unbroken stroke (device & trust) */}
      <line
        x1="14"
        y1="14"
        x2="50"
        y2="50"
        stroke={primaryColor}
        strokeWidth="10"
        strokeLinecap="round"
      />
      {/* Lower-left split stroke (fault side) */}
      <line
        x1="14"
        y1="50"
        x2="22"
        y2="42"
        stroke={primaryColor}
        strokeWidth="10"
        strokeLinecap="round"
      />
      {/* Upper-right Fix Blue segment (the fix) */}
      <line
        x1="42"
        y1="22"
        x2="50"
        y2="14"
        stroke={fixColor}
        strokeWidth="10"
        strokeLinecap="round"
      />
    </svg>
  );
};

interface WordmarkXProps {
  variant?: 'dark' | 'light' | 'mono-white' | 'mono-navy';
}

/**
 * Custom flat-terminal X glyph inside the FIXONIX wordmark,
 * carrying the Snap X motif in both X positions.
 */
const WordmarkX: React.FC<WordmarkXProps> = ({ variant = 'dark' }) => {
  const primaryColor =
    variant === 'dark' || variant === 'mono-white' ? '#FFFFFF' : '#0A1733';
  const fixColor =
    variant === 'mono-white'
      ? '#FFFFFF'
      : variant === 'mono-navy'
      ? '#0A1733'
      : '#2B74FF';

  return (
    <svg
      viewBox="0 0 28 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="inline-block h-[0.74em] w-[0.84em] -mt-[0.07em] mx-[0.015em] align-middle"
      aria-hidden="true"
    >
      {/* Unbroken diagonal with flat clipped terminals */}
      <polygon points="0.8,0 7.2,0 27.2,24 20.8,24" fill={primaryColor} />
      {/* Lower-left split stroke with flat clipped terminals */}
      <polygon points="0.8,24 7.2,24 12.6,17.5 9.4,13.6" fill={primaryColor} />
      {/* Upper-right Fix Blue stroke with flat clipped terminals */}
      <polygon points="15.4,10.4 18.6,6.5 27.2,0 20.8,0" fill={fixColor} />
    </svg>
  );
};

interface FixonixLogoProps {
  variant?: 'dark' | 'light' | 'mono-white' | 'mono-navy';
  layout?: 'horizontal' | 'stacked';
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
  className?: string;
}

export const FixonixLogo: React.FC<FixonixLogoProps> = ({
  variant = 'dark',
  layout = 'horizontal',
  size = 'md',
  showTagline = false,
  className = '',
}) => {
  const textColor =
    variant === 'dark' || variant === 'mono-white'
      ? 'text-white'
      : 'text-[#0A1733]';

  const taglineColor =
    variant === 'dark' || variant === 'mono-white'
      ? 'text-[#8A98B0]'
      : 'text-[#5A6A85]';

  const iconSizes = {
    sm: 'w-7 h-7',
    md: 'w-8 h-8',
    lg: 'w-14 h-14',
  };

  const wordmarkSizes = {
    sm: 'text-[1.125rem]',
    md: 'text-[1.275rem]',
    lg: 'text-[2.1rem]',
  };

  const wordmark = (
    <span
      className={`font-display font-bold tracking-[0.04em] leading-none uppercase inline-flex items-center select-none ${wordmarkSizes[size]} ${textColor}`}
      aria-label="FIXONIX"
    >
      <span>FI</span>
      <WordmarkX variant={variant} />
      <span>ONI</span>
      <WordmarkX variant={variant} />
    </span>
  );

  if (layout === 'stacked') {
    return (
      <span className={`inline-flex flex-col items-center gap-3 ${className}`}>
        <SnapXIcon variant={variant} className={iconSizes[size]} />
        {wordmark}
        {showTagline && (
          <span
            className={`text-[10px] font-semibold tracking-[0.22em] uppercase ${taglineColor}`}
          >
            Doorstep Electronics Repair
          </span>
        )}
      </span>
    );
  }

  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap ${className}`}>
      <SnapXIcon variant={variant} className={iconSizes[size]} />
      {wordmark}
    </span>
  );
};
