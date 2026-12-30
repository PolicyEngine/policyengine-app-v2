import { useState, type ReactNode } from 'react';
import { render, screen, userEvent, waitFor, within } from '@test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import AccountSettingsLayout from '@/components/settings/AccountSettingsLayout';
import AdminSettingsLayout from '@/components/settings/AdminSettingsLayout';
import type { AuthContextValue } from '@/libs/auth/AuthContext';
import type { CountryId } from '@/libs/countries';
import {
  answerMe,
  deferredResponse,
  itemResponse,
  meItemOfType,
} from '@/tests/fixtures/api/v2UserMocks';
import {
  createTestQueryClient,
  MeStatusProbe,
  UserSessionProviders,
} from '@/tests/fixtures/hooks/useMeMocks';
import { makeAuthValue, signedInAuthValue } from '@/tests/fixtures/libs/auth/authMocks';

const fetchMock = vi.fn();

const PAGE_CONTENT = 'The page inside the layout';

type SettingsLayout = typeof AccountSettingsLayout;

function renderLayout({
  Layout = AdminSettingsLayout,
  auth = signedInAuthValue(),
  countryId = 'us',
  pathname = `/${countryId}/admin/users`,
  page = <p>{PAGE_CONTENT}</p>,
}: {
  Layout?: SettingsLayout;
  auth?: AuthContextValue;
  countryId?: CountryId;
  pathname?: string;
  page?: ReactNode;
} = {}) {
  return render(
    <UserSessionProviders
      queryClient={createTestQueryClient()}
      session={{ auth, countryId, pathname }}
    >
      <Layout>{page}</Layout>
      <MeStatusProbe />
    </UserSessionProviders>,
    countryId
  );
}

/** A page with its own state, which it loses if it is mounted again. */
function PageWithState() {
  const [clicks, setClicks] = useState(0);
  return (
    <button type="button" onClick={() => setClicks(clicks + 1)}>
      Clicked {clicks} times
    </button>
  );
}

function sidebarNamed(name: string) {
  return screen.queryByRole('navigation', { name });
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

describe('AdminSettingsLayout', () => {
  test.each<CountryId>(['us', 'uk'])(
    'given an admin in %s then the Admin sidebar links to the users and invitations pages, with users marked as the current page',
    async (countryId) => {
      // Given
      answerMe(fetchMock, { meResponse: () => itemResponse(meItemOfType('admin')) });

      // When
      renderLayout({ countryId });

      // Then
      const sidebar = await screen.findByRole('navigation', { name: 'Admin' });
      const usersLink = within(sidebar).getByRole('link', { name: 'Users' });
      expect(usersLink).toHaveAttribute('href', `/${countryId}/admin/users`);
      expect(usersLink).toHaveAttribute('aria-current', 'page');
      const invitationsLink = within(sidebar).getByRole('link', { name: 'Invitations' });
      expect(invitationsLink).toHaveAttribute('href', `/${countryId}/admin/invitations`);
      expect(invitationsLink).not.toHaveAttribute('aria-current');
      expect(within(sidebar).getAllByRole('link')).toHaveLength(2);
      expect(screen.getByText(PAGE_CONTENT)).toBeInTheDocument();
    }
  );

  test('given an admin on another admin page then Users is not marked as the current page', async () => {
    // Given
    answerMe(fetchMock, { meResponse: () => itemResponse(meItemOfType('admin')) });

    // When
    renderLayout({ pathname: '/us/admin/users-archive' });

    // Then
    const sidebar = await screen.findByRole('navigation', { name: 'Admin' });
    expect(within(sidebar).getByRole('link', { name: 'Users' })).not.toHaveAttribute(
      'aria-current'
    );
  });

  test('given a standard user then the page shows without the sidebar', async () => {
    // Given
    answerMe(fetchMock);

    // When
    renderLayout();
    await screen.findByText('/v2/me status: success');

    // Then
    expect(sidebarNamed('Admin')).not.toBeInTheDocument();
    expect(screen.getByText(PAGE_CONTENT)).toBeInTheDocument();
  });

  test('given the user type is not known yet then the page shows without the sidebar', async () => {
    // Given
    const pendingMe = deferredResponse();
    answerMe(fetchMock, { meResponse: () => pendingMe.response });

    // When
    renderLayout();
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());

    // Then
    expect(screen.getByText('/v2/me status: pending')).toBeInTheDocument();
    expect(sidebarNamed('Admin')).not.toBeInTheDocument();
    expect(screen.getByText(PAGE_CONTENT)).toBeInTheDocument();
  });

  test('given the sidebar appears once /v2/me answers then the page keeps its state', async () => {
    // Given
    const user = userEvent.setup();
    const pendingMe = deferredResponse();
    answerMe(fetchMock, { meResponse: () => pendingMe.response });
    renderLayout({ page: <PageWithState /> });
    await user.click(screen.getByRole('button', { name: 'Clicked 0 times' }));

    // When
    pendingMe.answer(itemResponse(meItemOfType('admin')));

    // Then
    expect(await screen.findByRole('navigation', { name: 'Admin' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clicked 1 times' })).toBeInTheDocument();
  });
});

describe('AccountSettingsLayout', () => {
  test.each<CountryId>(['us', 'uk'])(
    'given the General page in %s then the My account sidebar lists General then My data, with General current',
    async (countryId) => {
      // Given
      answerMe(fetchMock);

      // When
      renderLayout({ Layout: AccountSettingsLayout, countryId, pathname: `/${countryId}/account` });

      // Then
      const sidebar = screen.getByRole('navigation', { name: 'My account' });
      const links = within(sidebar).getAllByRole('link');
      expect(links.map((link) => link.textContent)).toEqual(['General', 'My data']);
      expect(links[0]).toHaveAttribute('href', `/${countryId}/account`);
      expect(links[0]).toHaveAttribute('aria-current', 'page');
      expect(links[1]).toHaveAttribute('href', `/${countryId}/account/data`);
      expect(links[1]).not.toHaveAttribute('aria-current');
      expect(screen.getByText(PAGE_CONTENT)).toBeInTheDocument();
    }
  );

  test("given the account page then it sits 48px in from the shell's padding, its own margin beside its sidebar, not the shared one (audit 111, 114, visual review)", () => {
    // Given
    answerMe(fetchMock);

    // When
    renderLayout({ Layout: AccountSettingsLayout, pathname: '/us/account' });

    // Then: the sidebar and the page share the layout's row
    const layout = screen.getByRole('navigation', { name: 'My account' }).parentElement!;
    expect(layout).toContainElement(screen.getByText(PAGE_CONTENT));
    expect(layout).toHaveClass('tw:sm:px-4xl');
  });

  test('given the My data page then My data is the current page and General is not', () => {
    // Given
    answerMe(fetchMock);

    // When
    renderLayout({ Layout: AccountSettingsLayout, pathname: '/us/account/data' });

    // Then
    const sidebar = screen.getByRole('navigation', { name: 'My account' });
    expect(within(sidebar).getByRole('link', { name: 'My data' })).toHaveAttribute(
      'aria-current',
      'page'
    );
    expect(within(sidebar).getByRole('link', { name: 'General' })).not.toHaveAttribute(
      'aria-current'
    );
  });

  test.each<CountryId>(['us', 'uk'])(
    'given a signed-out visitor in %s then the account settings show Page not found and no sidebar',
    (countryId) => {
      // When
      renderLayout({
        Layout: AccountSettingsLayout,
        auth: makeAuthValue(),
        countryId,
        pathname: `/${countryId}/account`,
      });

      // Then
      expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument();
      expect(sidebarNamed('My account')).not.toBeInTheDocument();
    }
  );

  test('given sign-in is disabled then the account settings show Page not found', () => {
    // When
    renderLayout({
      Layout: AccountSettingsLayout,
      auth: makeAuthValue({ status: 'disabled' }),
      pathname: '/us/account',
    });

    // Then
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument();
    expect(sidebarNamed('My account')).not.toBeInTheDocument();
    expect(screen.queryByText(PAGE_CONTENT)).not.toBeInTheDocument();
  });

  test("given a signed-out visitor then the account page's own content never renders", () => {
    // Given
    const pageRendered = vi.fn();
    function AccountPageContent() {
      pageRendered();
      return <p>{PAGE_CONTENT}</p>;
    }

    // When
    renderLayout({
      Layout: AccountSettingsLayout,
      auth: makeAuthValue(),
      pathname: '/us/account/data',
      page: <AccountPageContent />,
    });

    // Then
    expect(pageRendered).not.toHaveBeenCalled();
    expect(screen.queryByText(PAGE_CONTENT)).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('given the session ends while an account page is open then the page becomes Page not found', () => {
    // Given
    answerMe(fetchMock);
    const queryClient = createTestQueryClient();
    const accountPage = (auth: AuthContextValue) => (
      <UserSessionProviders
        queryClient={queryClient}
        session={{ auth, countryId: 'us', pathname: '/us/account' }}
      >
        <AccountSettingsLayout>
          <p>{PAGE_CONTENT}</p>
        </AccountSettingsLayout>
      </UserSessionProviders>
    );
    const view = render(accountPage(signedInAuthValue()));
    expect(screen.getByText(PAGE_CONTENT)).toBeInTheDocument();

    // When
    view.rerender(accountPage(makeAuthValue({ sessionEnded: true })));

    // Then
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument();
    expect(sidebarNamed('My account')).not.toBeInTheDocument();
    expect(screen.queryByText(PAGE_CONTENT)).not.toBeInTheDocument();
  });
});
