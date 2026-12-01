import type { Metadata } from 'next';
import { ClosableScreen, ScreenError } from '@/components/closable-screen';
import { apiGet, type Member } from '@/lib/api';
import { ChangePasswordForm } from './change-password-form';

export const metadata: Metadata = { title: 'เปลี่ยนรหัสผ่าน' };

export default async function ChangePasswordPage() {
  const me = await apiGet<{ member: Member }>('/auth/me');

  return (
    <ClosableScreen title="เปลี่ยนรหัสผ่าน" closeHref="/settings">
      {me.ok ? <ChangePasswordForm username={me.data.member.username} /> : <ScreenError message={me.message} />}
    </ClosableScreen>
  );
}
