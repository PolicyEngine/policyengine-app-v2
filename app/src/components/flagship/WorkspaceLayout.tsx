import ModelCatalogGate from '@/components/flagship/ModelCatalogGate';
import { spacing } from '@/designTokens';
import { useV3SearchFileInBackground } from '@/hooks/useV3SearchCatalog';
import { useV3VariablesInBackground } from '@/hooks/useV3Variables';

interface WorkspaceLayoutProps {
  children: React.ReactNode;
}

/**
 * Shared layout for the working sections (Ask, Build, Reforms, saved
 * households): the content across the whole content area, within the
 * shell's side margin (see FlagshipShell). The draft reform is Build's own page, not a panel
 * here — elsewhere the top bar links back to it.
 */
export default function WorkspaceLayout({ children }: WorkspaceLayoutProps) {
  // On the v2 routes, the search file and the catalog version's variables
  // start downloading once the page has rendered, so they are in by the
  // time someone searches or builds a household (nothing on v1).
  useV3SearchFileInBackground();
  useV3VariablesInBackground();

  return (
    <div style={{ marginTop: spacing.md }}>
      <ModelCatalogGate>{children}</ModelCatalogGate>
    </div>
  );
}
