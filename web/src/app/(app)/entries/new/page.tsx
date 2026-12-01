import type { Metadata } from 'next';
import { asMainPagePath } from '@/lib/main-pages';
import { apiGet } from '@/lib/api';
import { loadEntryFormChoices } from '@/lib/entry-form-choices';
import { ClosableScreen, ScreenError } from '@/components/closable-screen';
import { RecordEntryForm } from './record-entry-form';

export const metadata: Metadata = { title: 'บันทึกรายการ' };

export default async function RecordEntryPage({ searchParams }: { searchParams: Promise<{ back?: string }> }) {
  const back = asMainPagePath((await searchParams).back);
  const choices = await loadEntryFormChoices(apiGet);

  return (
    <ClosableScreen title="บันทึกรายการ" closeHref={back}>
      {choices.ok ? <RecordEntryForm {...choices.data} /> : <ScreenError message={choices.message} />}
    </ClosableScreen>
  );
}
