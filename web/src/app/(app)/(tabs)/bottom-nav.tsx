'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { EntriesIcon, FoodBudgetIcon, HomeIcon, PlusIcon, SettingsIcon, YearIcon } from '@/components/icons';
import { recordEntryPath } from '@/lib/main-pages';

type Tab = { href: string; label: string; Icon: (props: { className?: string }) => React.ReactNode };

const tabsBeforeRecordButton: Tab[] = [
  { href: '/', label: 'หน้าหลัก', Icon: HomeIcon },
  { href: '/entries', label: 'รายการ', Icon: EntriesIcon },
];

const tabsAfterRecordButton: Tab[] = [
  { href: '/food-budget', label: 'งบค่ากิน', Icon: FoodBudgetIcon },
  { href: '/year', label: 'สรุปปี', Icon: YearIcon },
  { href: '/settings', label: 'ตั้งค่า', Icon: SettingsIcon },
];

function isCurrentTab(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

function TabLink({ tab, current }: { tab: Tab; current: boolean }) {
  return (
    <li>
      <Link
        href={tab.href}
        aria-current={current ? 'page' : undefined}
        className="flex h-full flex-col items-center justify-center gap-0.5 text-caption text-ink-2 outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink aria-[current=page]:font-bold aria-[current=page]:text-ink"
      >
        <tab.Icon />
        {tab.label}
      </Link>
    </li>
  );
}

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="เมนูหลัก" className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-background pb-safe-bottom">
      <ul className="mx-auto grid h-nav max-w-app grid-cols-6">
        {tabsBeforeRecordButton.map((tab) => (
          <TabLink key={tab.href} tab={tab} current={isCurrentTab(pathname, tab.href)} />
        ))}
        <li className="flex justify-center">
          <Link
            href={recordEntryPath(pathname)}
            aria-label="บันทึกรายการใหม่"
            className="-mt-fab-lift flex size-fab items-center justify-center rounded-full border-4 border-background bg-primary text-primary-foreground outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            <PlusIcon />
          </Link>
        </li>
        {tabsAfterRecordButton.map((tab) => (
          <TabLink key={tab.href} tab={tab} current={isCurrentTab(pathname, tab.href)} />
        ))}
      </ul>
    </nav>
  );
}
