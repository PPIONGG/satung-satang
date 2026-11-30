import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'สตุ้งสตางค์',
  description: 'บันทึกรายรับรายจ่ายของบ้าน',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
