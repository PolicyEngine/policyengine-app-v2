import type { ReactNode } from 'react';
import PageNotFound from '@/components/PageNotFound';
import { useAuthStatus } from '@/libs/auth/AuthContext';
import SettingsLayout from './SettingsLayout';
import { ACCOUNT_SETTINGS_PAGES } from './settingsPages';
import SettingsSidebar from './SettingsSidebar';

/**
 * The account settings ("My account" in the account menu): the shared
 * settings template with a sidebar of the account pages (General and My
 * data). For a visitor who is not signed in, or with sign-in off, the
 * account pages do not exist: the page is not found, with no sidebar, and
 * `children` never renders.
 */
export default function AccountSettingsLayout({ children }: { children: ReactNode }) {
  const { status } = useAuthStatus();
  if (status !== 'signed_in') {
    return (
      <SettingsLayout sidebar={null}>
        <PageNotFound />
      </SettingsLayout>
    );
  }
  return (
    <SettingsLayout sidebar={<SettingsSidebar label="My account" pages={ACCOUNT_SETTINGS_PAGES} />}>
      {children}
    </SettingsLayout>
  );
}
