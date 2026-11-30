import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { apiGet } from '@/lib/api';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'เข้าระบบ · สตุ้งสตางค์' };

export default async function LoginPage() {
  if ((await apiGet('/auth/me')).ok) redirect('/');

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">สตุ้งสตางค์</CardTitle>
          <CardDescription>เข้าระบบด้วยบัญชีของสมาชิก</CardDescription>
        </CardHeader>
        <CardContent>
          <LoginForm />
        </CardContent>
      </Card>
    </main>
  );
}
