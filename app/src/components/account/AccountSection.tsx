import type { ReactNode } from 'react';
import { AppLink } from '@/components/AppLink';
import { Button, Stack, Text, Title } from '@/components/ui';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useAuthStatus } from '@/libs/auth/AuthContext';
import { isAssociationCountry, type AssociationCountryId } from '@/types/v2User';
import { getCountryLabel } from '@/utils/geographyUtils';

interface AccountSectionProps {
  /** The page's heading, the name of its link in the "My account" sidebar. */
  title: string;
  /** What a user signed in to the US or UK calculator sees. */
  children: (countryId: AssociationCountryId) => ReactNode;
}

/**
 * One page of the account settings: its heading, then the page's own content
 * for a user in the US or UK. In a country without accounts every page says
 * the same instead, pointing to the US and UK. AccountSettingsLayout shows
 * "Page not found" to anyone who is not signed in, so they never reach this.
 */
export default function AccountSection({ title, children }: AccountSectionProps) {
  const auth = useAuthStatus();
  const countryId = useCurrentCountry();

  let content: ReactNode;
  if (!isAssociationCountry(countryId)) {
    // Accounts are for the US and UK: elsewhere there is no account to show.
    content = (
      <>
        <Text style={{ margin: 0 }}>
          Accounts store work for the US and UK calculators. Work in the{' '}
          {getCountryLabel(countryId)} calculator stays on this device. Manage your account from{' '}
          <AppLink to="/us/account">the US calculator</AppLink> or{' '}
          <AppLink to="/uk/account">the UK calculator</AppLink>.
        </Text>
        <div>
          <Button variant="outline" onClick={() => auth.signOut()}>
            Sign out
          </Button>
        </div>
      </>
    );
  } else {
    content = children(countryId);
  }

  return (
    <Stack gap="xl">
      <Title order={1} style={{ margin: 0 }}>
        {title}
      </Title>
      {content}
    </Stack>
  );
}
