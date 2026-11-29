import type { ReactNode } from 'react';
import './Badge.css';

export type BadgeVariant = 'verified' | 'caution' | 'critical' | 'neutral';

export interface BadgeProps {
  variant: BadgeVariant;
  /** The visible text. Status is always carried by this text and the icon, never by colour alone. */
  children: ReactNode;
}

/** Decorative icons. They are hidden from assistive technology because the text says it all. */
function Icon({ variant }: { variant: BadgeVariant }) {
  const common = {
    className: 'ot-badge__icon',
    width: 16,
    height: 16,
    viewBox: '0 0 16 16',
    'aria-hidden': true,
    focusable: false,
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.75,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  } as const;

  switch (variant) {
    case 'verified':
      // Shield with a check mark.
      return (
        <svg {...common}>
          <path d="M8 1.5 13.5 3.5v4.2c0 3.1-2.2 5.6-5.5 6.8-3.3-1.2-5.5-3.7-5.5-6.8V3.5L8 1.5Z" />
          <path d="m5.5 8 1.8 1.8L10.7 6.4" />
        </svg>
      );
    case 'caution':
      // Triangle with an exclamation mark.
      return (
        <svg {...common}>
          <path d="M8 2 14.5 13.5h-13L8 2Z" />
          <path d="M8 6.5v3.2M8 11.6v.1" />
        </svg>
      );
    case 'critical':
      // Circle with a cross.
      return (
        <svg {...common}>
          <circle cx="8" cy="8" r="6.2" />
          <path d="m5.7 5.7 4.6 4.6M10.3 5.7l-4.6 4.6" />
        </svg>
      );
    case 'neutral':
      // Circle with a dot.
      return (
        <svg {...common}>
          <circle cx="8" cy="8" r="6.2" />
          <path d="M8 8v.1" />
        </svg>
      );
  }
}

export function Badge({ variant, children }: BadgeProps) {
  return (
    <span className={`ot-badge ot-badge--${variant}`}>
      <Icon variant={variant} />
      <span className="ot-badge__text">{children}</span>
    </span>
  );
}
