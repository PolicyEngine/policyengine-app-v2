import { useMemo } from 'react';
import { createV2UserClient, type V2Credentials, type V2UserClient } from '@/api/v2UserClient';
import { useCountryContext } from '@/contexts/CountryContext';
import { isAssociationCountry } from '@/types/v2User';
import { useAuthStatus } from './AuthContext';
import { getBrowserUserId } from './browserUser';

/**
 * Who this session's PolicyEngine API requests are made as: signed in,
 * the session's access token; signed out in the US or UK, this browser's
 * unauthenticated user. With sign-in off, and outside the US and UK,
 * nothing is saved to the API, so no browser user is made and requests
 * carry no credential.
 */
export function useV2SessionCredentials(): V2Credentials {
  const { status, getAccessToken } = useAuthStatus();
  const countryId = useCountryContext();
  const browserUserId =
    status === 'signed_out' && isAssociationCountry(countryId) ? getBrowserUserId() : null;
  return useMemo(
    () =>
      status === 'signed_in'
        ? { kind: 'session', getAccessToken }
        : browserUserId
          ? { kind: 'unauthenticated', userId: browserUserId }
          : { kind: 'none' },
    [status, browserUserId, getAccessToken]
  );
}

/** A PolicyEngine API client for this session, sent with useV2SessionCredentials' credential. */
export function useV2UserClient(): V2UserClient {
  const credentials = useV2SessionCredentials();
  return useMemo(() => createV2UserClient({ credentials }), [credentials]);
}
