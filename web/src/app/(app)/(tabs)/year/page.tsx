import type { Metadata } from 'next';
import { EmptyScreen } from '@/components/page-parts';

export const metadata: Metadata = { title: 'สรุปทั้งปี' };

export default function YearPage() {
  return <EmptyScreen title="สรุปทั้งปี" />;
}
