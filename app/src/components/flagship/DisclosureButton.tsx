import type { ReactNode } from 'react';
import { IconChevronDown } from '@tabler/icons-react';
import { Button } from '@/components/ui';
import { spacing } from '@/designTokens';

/** A button that shows and hides what stands under it: "Show historic values", then "Hide historic values". */
export default function DisclosureButton({
  open,
  onToggle,
  icon,
  children,
}: {
  open: boolean;
  onToggle: () => void;
  icon: ReactNode;
  /** What it shows, as its name goes on after "Show" or "Hide". */
  children: ReactNode;
}) {
  return (
    <div>
      <Button
        variant="ghost"
        size="sm"
        aria-expanded={open}
        onClick={onToggle}
        style={{ marginLeft: `-${spacing.sm}` }}
      >
        {icon}
        {open ? 'Hide' : 'Show'} {children}
        <IconChevronDown
          style={{
            transform: open ? 'rotate(180deg)' : undefined,
            transition: 'transform 160ms ease',
          }}
        />
      </Button>
    </div>
  );
}
