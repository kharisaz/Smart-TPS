import React from 'react';

export interface UiconProps {
  /** Flaticon UIcons icon name without prefix, e.g. "apps", "leaf", "route", "bell" */
  name: string;
  /** "rr" = regular rounded (default), "sr" = solid rounded, "brands" = brand icons */
  variant?: 'rr' | 'sr' | 'brands';
  className?: string;
  title?: string;
}

/**
 * Renders official Flaticon UIcons (@flaticon/flaticon-uicons) with crisp flexbox centering.
 */
export const Uicon: React.FC<UiconProps> = ({
  name,
  variant = 'rr',
  className = '',
  title,
}) => {
  const prefix =
    variant === 'sr' ? 'fi-sr' : variant === 'brands' ? 'fi-brands' : 'fi-rr';
  return (
    <i
      className={`fi ${prefix}-${name} inline-flex shrink-0 items-center justify-center leading-none ${className}`}
      aria-hidden={title ? undefined : 'true'}
      title={title}
    />
  );
};
