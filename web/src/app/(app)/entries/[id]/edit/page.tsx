import type { Metadata } from 'next';
import { apiGet, type Entry } from '@/lib/api';
import { loadEntryFormChoices } from '@/lib/entry-form-choices';
import { ClosableScreen, ScreenError } from '@/components/closable-screen';
import { RecordEntryForm } from '../../new/record-entry-form';

export const metadata: Metadata = { title: 'แก้ไขรายการ' };

export default async function EditEntryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [entry, choices] = await Promise.all([
    apiGet<{ entry: Entry }>(`/entries/${encodeURIComponent(id)}`),
    loadEntryFormChoices(apiGet),
  ]);

  return (
    <ClosableScreen title="แก้ไขรายการ" closeHref={`/entries/${encodeURIComponent(id)}`}>
      {!entry.ok ? (
        <ScreenError message={entry.message} />
      ) : !choices.ok ? (
        <ScreenError message={choices.message} />
      ) : (
        <RecordEntryForm {...choices.data} editing={entry.data.entry} />
      )}
    </ClosableScreen>
  );
}
