import { primaryButtonClass } from '@/components/page-parts';
import { cn } from '@/lib/utils';

export function PrimaryButton({ children, ...props }: Omit<React.ComponentProps<'button'>, 'className'>) {
  return (
    <button {...props} className={cn(primaryButtonClass, 'w-full')}>
      {children}
    </button>
  );
}
