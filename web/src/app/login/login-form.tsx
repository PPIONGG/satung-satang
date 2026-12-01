'use client';

import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { PrimaryButton } from '@/components/primary-button';
import { fieldClass } from '@/components/page-parts';
import { callApi } from '@/lib/browser-api';
import { cn } from '@/lib/utils';


export function LoginForm() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    const result = await callApi('POST', '/auth/login', {
      username: form.get('username'),
      password: form.get('password'),
    });
    if (result.ok) {
      router.replace('/');
      router.refresh();
      return;
    }
    setError(result.message);
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <label htmlFor="username" className="text-label">
          ชื่อผู้ใช้
        </label>
        <input
          id="username"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          className={cn(fieldClass, 'w-full')}
        />
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor="password" className="text-label">
          รหัสผ่าน
        </label>
        <input id="password" name="password" type="password" autoComplete="current-password" required className={cn(fieldClass, 'w-full')} />
      </div>
      {error && (
        <p role="alert" className="text-body text-over">
          {error}
        </p>
      )}
      <PrimaryButton type="submit" disabled={busy}>
        {busy ? 'กำลังเข้าระบบ…' : 'เข้าระบบ'}
      </PrimaryButton>
    </form>
  );
}
