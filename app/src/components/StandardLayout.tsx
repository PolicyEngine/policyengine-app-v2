/**
 * StandardLayout - Standard application layout
 *
 * The app v3 shell: a slim top bar over the content area.
 *
 * Uses LayoutProvider to track nesting - if already inside a StandardLayout,
 * children are rendered directly without double-wrapping.
 */

import { LayoutProvider, useIsInsideLayout } from '@/contexts/LayoutContext';
import FlagshipShell from './flagship/FlagshipShell';

interface StandardLayoutProps {
  children: React.ReactNode;
}

export default function StandardLayout({ children }: StandardLayoutProps) {
  const isInsideLayout = useIsInsideLayout();

  // If already inside a StandardLayout, just render children directly
  // This prevents double-wrapping when pathways are inside router-provided layouts
  if (isInsideLayout) {
    return <>{children}</>;
  }

  return (
    <LayoutProvider>
      <FlagshipShell>{children}</FlagshipShell>
    </LayoutProvider>
  );
}
