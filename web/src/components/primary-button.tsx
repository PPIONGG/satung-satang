import { primaryButtonClass } from '@/components/page-parts';

export function PrimaryButton({ children, ...props }: Omit<React.ComponentProps<'button'>, 'className'>) {
  return (
    <button {...props} className={`${primaryButtonClass} w-full`}>
      {children}
    </button>
  );
}
