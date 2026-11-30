'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { callApi } from '@/lib/browser-api';

/**
 * Pages render on the server, which cannot hand the browser a renewed cookie.
 * This asks the API from the browser each time a page opens (including moves
 * between pages inside the app), so the session cookie gets its fresh 30 days,
 * and sends the visitor to /login if the session has ended.
 */
export function SessionKeeper() {
  const router = useRouter();
  // The layout stays mounted across in-app navigation, so the path drives the effect.
  const pathname = usePathname();
  useEffect(() => {
    void callApi('GET', '/auth/me').then((result) => {
      if (!result.ok && result.status === 401) router.replace('/login');
    });
  }, [pathname, router]);
  return null;
}
