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
