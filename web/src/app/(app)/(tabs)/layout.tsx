import { BottomNav } from './bottom-nav';

export default function TabsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <main className="mx-auto flex min-h-dvh max-w-app flex-col gap-section px-gutter pt-[calc(var(--spacing-safe-top)+var(--spacing-section))] pb-[calc(var(--spacing-nav)+var(--spacing-safe-bottom)+var(--spacing-section))]">
        {children}
      </main>
      <BottomNav />
    </>
  );
}
