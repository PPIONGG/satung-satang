export function ScreenTitle({ children }: { children: React.ReactNode }) {
  return <h1 className="text-screen-title">{children}</h1>;
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="border-t-3 border-ink pt-2 text-section-title">{title}</h2>
      {children}
    </section>
  );
}

export const outlinedLinkClass =
  'flex min-h-11 items-center px-3 text-label ring-1 ring-line ring-inset outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';

export function Line({ label, value, note, over }: { label: string; value: string; note?: string; over?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-line py-3">
      <dt className="min-w-0 text-body wrap-break-word">{label}</dt>
      <dd className="flex shrink-0 flex-col items-end">
        <span className="text-figure-sm tabular-nums">{value}</span>
        {note && <span className={`text-caption ${over ? 'text-over' : 'text-ink-2'}`}>{note}</span>}
      </dd>
    </div>
  );
}

export function NoContentYet() {
  return <p className="border-t-3 border-ink pt-2 text-body text-ink-2">หน้านี้ยังไม่มีเนื้อหา</p>;
}

export function EmptyScreen({ title }: { title: string }) {
  return (
    <>
      <ScreenTitle>{title}</ScreenTitle>
      <NoContentYet />
    </>
  );
}
