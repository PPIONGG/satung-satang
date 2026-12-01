'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { EntriesIcon, FoodBudgetIcon, HomeIcon, PlusIcon, SettingsIcon, YearIcon } from '@/components/icons';
import { sinksWhenPressed, smallPrimaryButtonClass } from '@/components/page-parts';
import { ThemeToggle } from '@/components/theme-toggle';
import { appName } from '@/lib/brand';
import { useRecordPanel } from '@/components/record-panel';
import { type MainPagePath, mainPagePaths } from '@/lib/main-pages';
import { cn } from '@/lib/utils';

type Tab = { label: string; Icon: (props: { className?: string }) => React.ReactNode };

const tabs: Record<MainPagePath, Tab> = {
  '/': { label: 'หน้าหลัก', Icon: HomeIcon },
  '/entries': { label: 'รายการ', Icon: EntriesIcon },
  '/food-budget': { label: 'งบค่ากิน', Icon: FoodBudgetIcon },
  '/year': { label: 'สรุปปี', Icon: YearIcon },
  '/settings': { label: 'ตั้งค่า', Icon: SettingsIcon },
};

const RECORD_LABEL = 'บันทึกรายการใหม่';

function isCurrentTab(pathname: string, href: MainPagePath): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function TopBar() {
  const pathname = usePathname();
  const { openRecord } = useRecordPanel();

  return (
    <header className="sticky top-0 z-10 hidden border-b-2 border-line bg-bg pt-safe-top sm:block">
      <div className="mx-auto flex h-top-bar max-w-page items-center gap-3 px-gutter">
        <Link href="/" className="shrink-0 font-heading text-section-title">
          {appName}
        </Link>
        <nav aria-label="เมนูหลัก" className="min-w-0 flex-1 overflow-x-auto">
          <ul className="flex w-max gap-1 py-1.5 pl-1">
            {mainPagePaths.map((href) => (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={isCurrentTab(pathname, href) ? 'page' : undefined}
                  className="flex min-h-11 items-center rounded-full px-4 text-label whitespace-nowrap text-ink-2 hover:bg-btn-off hover:text-ink aria-[current=page]:bg-primary-soft aria-[current=page]:text-ink"
                >
                  {tabs[href].label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <button type="button" onClick={(event) => openRecord(event.currentTarget)} aria-label={RECORD_LABEL} className={cn(smallPrimaryButtonClass, 'shrink-0')}>
          <PlusIcon className="size-5" />
          บันทึก
        </button>
        <ThemeToggle compact />
      </div>
    </header>
  );
}

export function BottomNav() {
  const pathname = usePathname();
  const { openRecord } = useRecordPanel();

  return (
    <>
      <button
        type="button"
        onClick={(event) => openRecord(event.currentTarget)}
        aria-label={RECORD_LABEL}
        className={cn('fixed right-gutter bottom-[calc(var(--spacing-nav)+var(--spacing-safe-bottom)+var(--spacing-gutter))] z-20 flex size-fab items-center justify-center rounded-full bg-primary text-on-primary', sinksWhenPressed, 'sm:hidden')}
      >
        <PlusIcon />
      </button>
      <nav aria-label="เมนูหลัก" className="fixed inset-x-0 bottom-0 z-10 border-t-2 border-line bg-card pb-safe-bottom sm:hidden">
        <ul className="grid h-nav grid-cols-5 gap-1 px-2 py-1.5">
          {mainPagePaths.map((href) => {
            const { label, Icon } = tabs[href];
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={isCurrentTab(pathname, href) ? 'page' : undefined}
                  className="flex h-full flex-col items-center justify-center gap-0.5 rounded-tile text-caption text-ink-2 aria-[current=page]:bg-primary-soft aria-[current=page]:font-semibold aria-[current=page]:text-ink"
                >
                  <Icon />
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
