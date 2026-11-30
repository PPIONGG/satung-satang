import type { Metadata } from 'next';
import { EmptyScreen } from '@/components/page-parts';

export const metadata: Metadata = { title: 'งบค่ากิน' };

export default function FoodBudgetPage() {
  return <EmptyScreen title="งบค่ากิน" />;
}
