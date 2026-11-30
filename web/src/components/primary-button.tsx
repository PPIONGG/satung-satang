export function PrimaryButton({ children, ...props }: Omit<React.ComponentProps<'button'>, 'className'>) {
  return (
    <button
      {...props}
      className="h-action w-full rounded-action bg-primary text-figure-sm font-bold text-primary-foreground outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:bg-action-off disabled:text-ink-2"
    >
      {children}
    </button>
  );
}
