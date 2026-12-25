import { Stack, Title } from '@/components/ui';

/**
 * What a workspace page shows to a visitor it does not exist for, such as an
 * account page to someone who is not signed in.
 */
export default function PageNotFound() {
  return (
    <Stack gap="xl">
      <Title order={1} style={{ margin: 0 }}>
        Page not found
      </Title>
    </Stack>
  );
}
