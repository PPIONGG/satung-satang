'use client';

import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { PrimaryButton } from '@/components/primary-button';
import { fieldClass } from '@/components/page-parts';
import { callApi } from '@/lib/browser-api';
import { cn } from '@/lib/utils';

const NEW_PASSWORD_MIN_LENGTH = 8;

interface Draft {
  currentPassword: string;
  newPassword: string;
  repeatedPassword: string;
}

function missingStep(draft: Draft): string | null {
  if (!draft.currentPassword) return 'ใส่รหัสผ่านเดิมก่อน';
  if (!draft.newPassword) return 'ใส่รหัสผ่านใหม่ก่อน';
  if (!draft.repeatedPassword) return 'ใส่รหัสผ่านใหม่อีกครั้ง';
  return null;
}

export function ChangePasswordForm({ username }: { username: string }) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>({ currentPassword: '', newPassword: '', repeatedPassword: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const missing = missingStep(draft);

  function update(field: keyof Draft, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
    setError(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (missing || busy) return;
    if (draft.newPassword !== draft.repeatedPassword) {
      setError('รหัสผ่านใหม่สองช่องไม่ตรงกัน');
      return;
    }
    setBusy(true);
    setError(null);
    const result = await callApi('POST', '/auth/password', {
      currentPassword: draft.currentPassword,
      newPassword: draft.newPassword,
    });
    if (result.ok) {
      router.push('/settings?passwordChanged=1');
      router.refresh();
      return;
    }
    setError(result.message);
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="flex flex-1 flex-col gap-section">
      <input type="text" name="username" autoComplete="username" value={username} readOnly hidden />
      <label className="flex flex-col gap-2">
        <span className="text-label">รหัสผ่านเดิม</span>
        <input
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          value={draft.currentPassword}
          onChange={(event) => update('currentPassword', event.target.value)}
          className={cn(fieldClass, 'w-full')}
        />
      </label>
      <label className="flex flex-col gap-2">
        <span className="text-label">
          รหัสผ่านใหม่ <span className="font-normal text-ink-2">อย่างน้อย {NEW_PASSWORD_MIN_LENGTH} ตัวอักษร</span>
        </span>
        <input
          name="newPassword"
          type="password"
          autoComplete="new-password"
          value={draft.newPassword}
          onChange={(event) => update('newPassword', event.target.value)}
          className={cn(fieldClass, 'w-full')}
        />
      </label>
      <label className="flex flex-col gap-2">
        <span className="text-label">รหัสผ่านใหม่อีกครั้ง</span>
        <input
          name="repeatedPassword"
          type="password"
          autoComplete="new-password"
          value={draft.repeatedPassword}
          onChange={(event) => update('repeatedPassword', event.target.value)}
          className={cn(fieldClass, 'w-full')}
        />
      </label>

      <div className="sticky bottom-0 -mx-gutter mt-auto flex flex-col gap-2 border-t-2 border-line bg-bg px-gutter pt-3 pb-[calc(var(--spacing-safe-bottom)+var(--spacing)*3)]">
        {error ? (
          <p role="alert" className="text-body text-over">
            {error}
          </p>
        ) : (
          <p className="text-caption text-ink-2">{missing ?? 'อุปกรณ์อื่นที่เข้าระบบไว้จะถูกออกจากระบบ'}</p>
        )}
        <PrimaryButton type="submit" disabled={missing !== null || busy}>
          {busy ? 'กำลังเปลี่ยน…' : 'เปลี่ยนรหัสผ่าน'}
        </PrimaryButton>
      </div>
    </form>
  );
}
