'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { callApi } from '@/lib/browser-api';

export function LogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function logout() {
    setBusy(true);
    setError(null);
    const result = await callApi('POST', '/auth/logout');
    // 401 means the session had already ended: the visitor is logged out either way.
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
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      )}
      <Button variant="outline" size="sm" onClick={logout} disabled={busy}>
        ออกจากระบบ
      </Button>
    </div>
  );
}
