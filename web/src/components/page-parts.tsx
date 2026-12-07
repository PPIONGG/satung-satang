import type { Category } from '@/lib/api';
import { cn } from '@/lib/utils';

export const KEPT_WHEN_OFFLINE = 'ข้อมูลที่กรอกยังอยู่ กดบันทึกอีกครั้งเมื่อต่อเน็ตได้';
const TITLE_MAX_LENGTH = 100;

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

export function Switch({
  label,
  checked,
  disabled,
  describedBy,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  describedBy?: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex min-h-11 w-full items-center justify-between gap-3 text-left disabled:text-ink-2"
    >
      <span className="text-label">{label}</span>
      <span
        aria-hidden="true"
        className={cn(
          'inline-flex h-7 w-12 shrink-0 items-center rounded-full border-2',
          disabled ? 'border-line bg-btn-off' : checked ? 'border-primary-edge bg-primary' : 'border-edge bg-track',
        )}
      >
        <span
          className={cn('size-5 rounded-full motion-safe:transition-transform', checked ? 'translate-x-5.5 bg-on-primary' : 'translate-x-0.5 bg-edge')}
        />
      </span>
    </button>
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

export function AmountField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="flex flex-col gap-2">
      <span className="text-label">{label}</span>
      <span className={fieldBoxClass}>
        <span className="text-figure-lg text-ink-2">฿</span>
        <input
          name="amount"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={cn(fieldBoxInputClass, 'money text-input-amount')}
        />
      </span>
    </label>
  );
}

export function CategoryPicker({
  categories,
  selectedId,
  emptyText,
  onSelect,
}: {
  categories: Category[];
  selectedId: string;
  emptyText: string;
  onSelect: (categoryId: string) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-label">หมวด</legend>
      {categories.length === 0 ? (
        <p className="text-body text-ink-2">{emptyText}</p>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {categories.map((category) => (
            <button key={category.id} type="button" aria-pressed={selectedId === category.id} onClick={() => onSelect(category.id)} className={chipClass}>
              {category.name}
            </button>
          ))}
        </div>
      )}
    </fieldset>
  );
}

export function TitleField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="flex flex-col gap-2">
      <span className="text-label">{label}</span>
      <input name="title" autoComplete="off" maxLength={TITLE_MAX_LENGTH} value={value} onChange={(event) => onChange(event.target.value)} className={cn(fieldClass, 'w-full')} />
    </label>
  );
}

export function SaveBar({ error, hint, busy, disabled }: { error: string | null; hint: string; busy: boolean; disabled: boolean }) {
  return (
    <div className="sticky bottom-0 -mx-gutter mt-auto flex flex-col gap-2 border-t-2 border-line bg-inherit px-gutter pt-3 pb-[calc(var(--spacing-safe-bottom)+var(--spacing)*3)]">
      {error ? (
        <p role="alert" className="text-body text-over">
          {error}
        </p>
      ) : (
        <p className="text-caption text-ink-2">{hint}</p>
      )}
      <button type="submit" disabled={disabled} className={cn(primaryButtonClass, 'w-full')}>
        {busy ? 'กำลังบันทึก…' : 'บันทึก'}
      </button>
    </div>
  );
}
