import type { CSSProperties } from 'react';

export function staggerStep(step: number): CSSProperties {
  return { '--i': step } as CSSProperties;
}
