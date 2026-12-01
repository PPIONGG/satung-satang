'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { secondaryButtonClass } from '@/components/page-parts';
import { callApi } from '@/lib/browser-api';

export function LogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function logout() {
    setBusy(true);
    setError(null);
    const result = await callApi('POST', '/auth/logout');
    if (result.ok || result.status === 401) {
      router.replace('/login');
      router.refresh();
      return;
    }
    setError(result.message);
    setBusy(false);
  }

  return (
    <div className="flex items-center gap-2">
      {error && (
        <span role="alert" className="text-caption text-over">
          {error}
        </span>
      )}
      <button type="button" onClick={logout} disabled={busy} className={secondaryButtonClass}>
        ออกจากระบบ
      </button>
    </div>
  );
}
