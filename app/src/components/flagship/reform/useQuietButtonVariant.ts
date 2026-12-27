import { useMediaQuery } from '@/hooks/useMediaQuery';
import { PHONE_QUERY } from '@/libs/flagship/viewport';

/**
 * How "Discard" and "Add model assumptions" look: on a phone, boxed like the
 * buttons beside them; wider, a text button.
 */
export function useQuietButtonVariant(): 'outline' | 'ghost' {
  return useMediaQuery(PHONE_QUERY) ? 'outline' : 'ghost';
}
