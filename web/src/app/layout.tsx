import type { Metadata, Viewport } from 'next';
import { Bai_Jamjuree } from 'next/font/google';
import { appDescription, appName, brandColours } from '@/lib/brand';
import './globals.css';

const baiJamjuree = Bai_Jamjuree({
  subsets: ['thai', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-bai-jamjuree',
  display: 'swap',
});

export const metadata: Metadata = {
  title: { default: appName, template: `%s · ${appName}` },
  description: appDescription,
  applicationName: appName,
  appleWebApp: { capable: true, title: appName, statusBarStyle: 'default' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: brandColours.background,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th" className={baiJamjuree.variable}>
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
