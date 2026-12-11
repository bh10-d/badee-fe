import type * as React from 'react';
import { cadCx, cadMotion } from './cad-motion.tokens';

export type CadRevealVariant = 'fade' | 'rise' | 'pop';

const REVEAL_CLASS_MAP: Record<CadRevealVariant, string> = {
  fade: cadMotion.fadeIn,
  rise: cadMotion.layerRise,
  pop: cadMotion.popIn,
};

export interface CadRevealProps {
  as?: 'div' | 'p' | 'span' | 'section';
  variant?: CadRevealVariant;
  delayMs?: number;
  durationMs?: number;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}

/**
 * Portable declarative reveal primitive — drop around any text, card, or graphic
 * to give it calibrated CAD expo-out entrance motion.
 */
export function CadReveal({
  as = 'div',
  variant = 'fade',
  delayMs,
  durationMs,
  className,
  style,
  children,
}: CadRevealProps) {
  const mergedStyle: React.CSSProperties = {
    ...style,
    ...(delayMs !== undefined ? { animationDelay: `${Math.max(0, Math.round(delayMs))}ms` } : {}),
    ...(durationMs !== undefined ? { animationDuration: `${Math.max(1, Math.round(durationMs))}ms` } : {}),
  };

  const Tag = as;
  return (
    <Tag className={cadCx(REVEAL_CLASS_MAP[variant], className)} style={mergedStyle}>
      {children}
    </Tag>
  );
}

export interface CadShimmerProps {
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Zero-dependency OKLCH diagonal shimmer block — works standalone in any React app.
 */
export function CadShimmer({ className, style }: CadShimmerProps) {
  return <div aria-hidden="true" className={cadCx(cadMotion.skeleton, className)} style={style} />;
}
