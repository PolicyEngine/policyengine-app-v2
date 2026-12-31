import type { ComponentType, ReactNode } from 'react';
import { PageCatalogVersionContext } from '@/contexts/PageCatalogVersionContext';
import { TEST_POLICYENGINE_VERSION } from '@/tests/fixtures/api/publicApi/modelCatalogMocks';

/**
 * A page under /{countryId}/ whose server read API v2's running version
 * (`version`), as CountryShell gives it to every such page.
 */
export function PageWithCatalogVersion({
  children,
  version = TEST_POLICYENGINE_VERSION,
}: {
  children: ReactNode;
  version?: string | null;
}) {
  return (
    <PageCatalogVersionContext.Provider value={version}>
      {children}
    </PageCatalogVersionContext.Provider>
  );
}

/** A test wrapper, inside a page whose server read `version`. */
export function withPageCatalogVersion(
  Wrapper: ComponentType<{ children: ReactNode }>,
  version: string | null = TEST_POLICYENGINE_VERSION
) {
  return function WrapperOnPageWithCatalogVersion({ children }: { children: ReactNode }) {
    return (
      <Wrapper>
        <PageWithCatalogVersion version={version}>{children}</PageWithCatalogVersion>
      </Wrapper>
    );
  };
}
