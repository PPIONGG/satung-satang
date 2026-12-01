import type { Metadata, Viewport } from 'next';
import { IBM_Plex_Mono, Mali, Sarabun } from 'next/font/google';
import { appDescription, appName, brandColours } from '@/lib/brand';
import { ThemeScript } from '@/components/theme-script';
import './globals.css';
import { cn } from '@/lib/utils';

const sarabun = Sarabun({
  subsets: ['thai', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sarabun',
  display: 'swap',
});

const mali = Mali({
  subsets: ['thai', 'latin'],
  weight: ['600', '700'],
  variable: '--font-mali',
  display: 'swap',
});

const plexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-plex-mono',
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
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: brandColours.bg },
    { media: '(prefers-color-scheme: dark)', color: brandColours.bgDark },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th" className={cn(sarabun.variable, mali.variable, plexMono.variable)} suppressHydrationWarning>
      <body className="min-h-dvh antialiased">
        <ThemeScript />
        {children}
      </body>
    </html>
  );
}
