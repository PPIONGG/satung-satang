'use client';

import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { countedAmount, type CountedFigure, countStart } from '@/lib/count-figure';

const ENTRANCE_MS = 1400;
const COUNT_MS = 1000;

let enteredOnce = false;

export function useEntering(): boolean {
  const [entering, setEntering] = useState(() => !enteredOnce);
  useEffect(() => {
    enteredOnce = true;
    if (!entering) return;
    const timer = setTimeout(() => setEntering(false), ENTRANCE_MS);
    return () => clearTimeout(timer);
  }, [entering]);
  return entering;
}

function wantsReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function useCountTo(amount: number, kind: string, firstFrom: number | null): number {
  const [shown, setShown] = useState(amount);
  const counted = useRef<CountedFigure | null>(null);

  useLayoutEffect(() => {
    const from = countStart({ previous: counted.current, kind, amount, firstFrom, reducedMotion: wantsReducedMotion() });
    const rememberCounted = () => {
      counted.current = { kind, amount };
    };
    if (from === null) {
      setShown(amount);
      rememberCounted();
      return;
    }
    let frame = 0;
    const started = performance.now();
    const step = (now: number) => {
      const progress = (now - started) / COUNT_MS;
      setShown(countedAmount(from, amount, progress));
      if (progress < 1) frame = requestAnimationFrame(step);
      else rememberCounted();
    };
    setShown(from);
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [amount, kind, firstFrom]);

  return shown;
}

export function staggerStep(step: number): CSSProperties {
  return { '--i': step } as CSSProperties;
}
