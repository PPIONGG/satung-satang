'use client';

import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { PrimaryButton } from '@/components/primary-button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { callApi } from '@/lib/browser-api';

const labelClass = 'font-semibold';
const inputClass = 'h-12 bg-paper px-3 shadow-none md:text-base';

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
        <Label htmlFor="username" className={labelClass}>
          ชื่อผู้ใช้
        </Label>
        <Input
          id="username"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          className={inputClass}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="password" className={labelClass}>
          รหัสผ่าน
        </Label>
        <Input id="password" name="password" type="password" autoComplete="current-password" required className={inputClass} />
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
