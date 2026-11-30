'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { callApi } from '@/lib/browser-api';

/** External: Next.js Server Components cannot set cookies, so the browser renews its own. */
export function SessionKeeper() {
  const router = useRouter();
  // External: Next.js keeps layouts mounted across in-app navigation, so the path drives the effect.
  const pathname = usePathname();
  useEffect(() => {
    void callApi('GET', '/auth/me').then((result) => {
      if (!result.ok && result.status === 401) router.replace('/login');
    });
  }, [pathname, router]);
  return null;
}
