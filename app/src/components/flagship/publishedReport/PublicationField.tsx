import { useId, type ReactNode } from 'react';
import { Label, Stack, Text } from '@/components/ui';
import { colors } from '@/designTokens';

interface PublicationFieldProps {
  label: string;
  /** Under the field: what it is for, or its limit. */
  hint?: ReactNode;
  /** Under the field: why what it holds can't be used. */
  error?: string | null;
  /** Draws the field, with what ties it to its label and messages. */
  children: (field: {
    id: string;
    'aria-describedby': string | undefined;
    'aria-invalid': boolean;
  }) => ReactNode;
}

/** A field of the author's form, under its label. */
export default function PublicationField({ label, hint, error, children }: PublicationFieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(' ');
  return (
    <Stack gap="xs">
      <Label htmlFor={id}>{label}</Label>
      {children({
        id,
        'aria-describedby': describedBy || undefined,
        'aria-invalid': !!error,
      })}
      {error && (
        <Text id={errorId} role="alert" size="xs" className="tw:text-red-700" style={{ margin: 0 }}>
          {error}
        </Text>
      )}
      {hint && (
        <Text id={hintId} size="xs" style={{ margin: 0, color: colors.text.secondary }}>
          {hint}
        </Text>
      )}
    </Stack>
  );
}
