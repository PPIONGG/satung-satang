import { cn } from '@/lib/utils';

export const cardClass = 'rounded-card border-2 border-line bg-card';

export const tileClass = 'rounded-tile bg-paper px-4 py-3';

export const liftsOnHover = 'motion-safe:transition not-disabled:hover:shadow-lift motion-safe:not-disabled:hover:-translate-y-px';

export const sinksWhenPressed = 'shadow-press motion-safe:transition motion-safe:not-disabled:hover:-translate-y-px motion-safe:not-disabled:active:translate-y-1 active:shadow-none disabled:bg-btn-off disabled:text-ink-2 disabled:shadow-none';

export const primaryButtonClass = cn('inline-flex min-h-action items-center justify-center gap-2 rounded-full bg-primary px-6 text-figure-sm font-bold text-on-primary', sinksWhenPressed);

export const smallPrimaryButtonClass = cn('inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-4 text-label text-on-primary', sinksWhenPressed);

const outlinedButtonClass = cn('inline-flex min-h-11 items-center justify-center gap-2 rounded-full border-2 px-4 text-label', liftsOnHover, 'disabled:text-ink-2');

export const secondaryButtonClass = cn(outlinedButtonClass, 'border-line bg-card text-ink');

export const dangerButtonClass = cn(outlinedButtonClass, 'border-line bg-card text-over');

export const confirmDangerButtonClass = cn(outlinedButtonClass, 'border-over bg-over-soft text-over');

export const closeButtonClass = '-mr-2 flex size-11 items-center justify-center rounded-full text-ink hover:bg-btn-off';

export const iconButtonClass = cn('inline-flex size-11 shrink-0 items-center justify-center rounded-full border-2 border-line bg-card text-ink', liftsOnHover);

const chipLookClass = cn('inline-flex min-h-11 items-center justify-center rounded-full border-2 border-transparent bg-btn-off py-2 text-center text-body text-ink', liftsOnHover, 'aria-pressed:border-ink aria-pressed:bg-primary aria-pressed:font-semibold aria-pressed:text-on-primary', 'aria-selected:border-ink aria-selected:bg-primary aria-selected:font-semibold aria-selected:text-on-primary');

export const chipClass = cn(chipLookClass, 'px-4');

export const compactChipClass = cn(chipLookClass, 'px-1');

const fieldShape = 'h-field min-w-0 rounded-field border-2 border-edge bg-field px-3 text-ink placeholder:text-ink-2';

export const fieldClass = cn(fieldShape, 'text-body');

export const numberFieldClass = cn(fieldShape, 'money text-right text-figure-md');

export const fieldBoxClass =
  'flex min-h-field min-w-0 items-baseline gap-1 rounded-field border-2 border-edge bg-field px-3 py-2 focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-focus';

export const fieldBoxInputClass = 'w-full min-w-0 bg-transparent text-ink outline-none placeholder:text-ink-2';

export function ScreenTitle({ children }: { children: React.ReactNode }) {
  return <h1 className="text-screen-title">{children}</h1>;
}

export function Section({ title, children }: { title: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className={cn(cardClass, 'flex min-w-0 flex-col gap-3 p-4 sm:p-5')}>
      <h2 className="text-section-title">{title}</h2>
      {children}
    </section>
  );
}

export function Line({ label, value, note, over }: { label: string; value: string; note?: string; over?: boolean }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 border-b border-line py-3 last:border-b-0">
      <dt className="min-w-0 text-body">{label}</dt>
      <dd className="ml-auto flex flex-col items-end">
        <span className="money text-figure-sm">{value}</span>
        {note && <span className={cn('text-caption', over ? 'text-over' : 'text-ink-2')}>{note}</span>}
      </dd>
    </div>
  );
}

export function NoContentYet() {
  return <p className={cn(cardClass, 'p-4 text-body text-ink-2')}>หน้านี้ยังไม่มีเนื้อหา</p>;
}

export function EmptyScreen({ title }: { title: string }) {
  return (
    <>
      <ScreenTitle>{title}</ScreenTitle>
      <NoContentYet />
    </>
  );
}
