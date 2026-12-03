export function LegendLine({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-center gap-2 text-caption text-ink-2">
      <span aria-hidden="true" className="w-5 border-t-2 border-dashed border-ink-2" />
      {children}
    </p>
  );
}
