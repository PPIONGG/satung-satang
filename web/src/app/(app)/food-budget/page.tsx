import { redirect } from 'next/navigation';
import { cyclePath } from '@/components/cycle-switcher';

export default async function FoodBudgetMovedPage({ searchParams }: { searchParams: Promise<{ cycle?: string }> }) {
  const { cycle } = await searchParams;
  redirect(cyclePath('/budgets', cycle));
}
