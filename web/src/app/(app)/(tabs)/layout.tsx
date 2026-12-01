import { BottomNav, TopBar } from './main-menu';

export default function TabsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <TopBar />
      <main className="mx-auto flex min-h-dvh w-full max-w-page flex-col gap-section px-gutter pt-[calc(var(--spacing-safe-top)+var(--spacing-section))] pb-[calc(var(--spacing-nav)+var(--spacing-safe-bottom)+var(--spacing-fab)+var(--spacing-gutter)*2)] sm:min-h-[calc(100dvh-var(--spacing-top-bar))] sm:pt-section sm:pb-section">
        {children}
      </main>
      <BottomNav />
    </>
  );
}
