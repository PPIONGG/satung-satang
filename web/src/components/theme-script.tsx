'use client';

import { useServerInsertedHTML } from 'next/navigation';
import { useRef } from 'react';
import { applyStoredThemeScript } from '@/lib/theme';

export function ThemeScript() {
  const inserted = useRef(false);
  useServerInsertedHTML(() => {
    if (inserted.current) return null;
    inserted.current = true;
    return <script dangerouslySetInnerHTML={{ __html: applyStoredThemeScript }} />;
  });
  return null;
}
