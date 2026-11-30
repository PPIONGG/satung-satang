import type { Metadata } from 'next';
import { EmptyScreen } from '@/components/page-parts';

export const metadata: Metadata = { title: 'รายการ' };

export default function EntriesPage() {
  return <EmptyScreen title="รายการ" />;
}
