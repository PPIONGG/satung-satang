export function LegendLine({ dashed, children }: { dashed?: boolean; children: React.ReactNode }) {
  return (
    <p className="flex items-center gap-2 text-caption text-ink-2">
      {dashed ? (
        <span aria-hidden="true" className="w-5 border-t-2 border-dashed border-ink-2" />
      ) : (
        <span aria-hidden="true" className="h-3 w-0.75 rounded-full bg-ink" />
      )}
      {children}
    </p>
  );
}
