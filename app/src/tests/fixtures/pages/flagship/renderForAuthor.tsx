import type { ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@test-utils';
import { vi } from 'vitest';
import { LocationProvider } from '@/contexts/LocationContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
import type { AuthContextValue } from '@/libs/auth/AuthContext';
import { testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import { AuthTestProvider, signedInAuthValue } from '@/tests/fixtures/libs/auth/authMocks';
import { OWN_REPORT_ID } from '@/tests/fixtures/pages/flagship/publishReportMocks';

/** The path of the report's own page, and of the page its author publishes it from. */
export const REPORT_PAGE = `/us/report/${OWN_REPORT_ID}`;
export const PUBLISH_PAGE = `${REPORT_PAGE}/publish`;

/** Draws a page at `pathname` for a signed-in session, or for the session given. */
export function renderForAuthor(
  page: ReactNode,
  {
    pathname = PUBLISH_PAGE,
    session = signedInAuthValue(),
  }: { pathname?: string; session?: AuthContextValue } = {}
) {
  const navigation = { push: vi.fn(), replace: vi.fn(), back: vi.fn() };
  const queryClient = testQueryClient();
  const view = render(
    <AuthTestProvider value={session}>
      <QueryClientProvider client={queryClient}>
        <LocationProvider value={{ pathname, search: '' }}>
          <NavigationProvider value={navigation}>{page}</NavigationProvider>
        </LocationProvider>
      </QueryClientProvider>
    </AuthTestProvider>
  );
  return { ...view, navigation, queryClient };
}
