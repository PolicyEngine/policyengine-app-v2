import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { components } from '@/api/publicApi/schema';
import { removePublicationImage, uploadPublicationImage } from '@/api/v2PublicationImages';
import { publicationKeys } from '@/api/v2Publications';
import PublicationField from '@/components/flagship/publishedReport/PublicationField';
import { Button, Group, Stack, Text } from '@/components/ui';
import { colors } from '@/designTokens';
import { useV2ReportClient } from '@/hooks/useV2Reports';
import {
  MAXIMUM_PUBLICATION_IMAGE_BYTES,
  PUBLICATION_IMAGE_MEDIA_TYPES,
  publicationImageMediaType,
  publishedReportImagePath,
} from '@/libs/flagship/publishedReportImage';

type PublishedImage = components['schemas']['PublishedImageItem'];

interface PublicationPictureFieldProps {
  countryId: string;
  /** The saved report's ID, which is also its public page's. */
  userReportId: string;
  /** The page's picture, as its publication names it; null when it has none. */
  image: PublishedImage | null;
  /** The copy of the picture that `usePictureAddress` read; null while there is none. */
  shownPicture: string | null;
}

const PICTURE_ALT = "The page's cover image";
const BYTES = new Intl.NumberFormat('en-US');

/** Why `file` can't be the page's picture; null when it can. */
function pictureRefusal(file: File): string | null {
  if (publicationImageMediaType(file.type) === null) {
    return `Choose a PNG, JPEG or WebP image. “${file.name}” is not one.`;
  }
  if (file.size > MAXIMUM_PUBLICATION_IMAGE_BYTES) {
    return `This image is ${BYTES.format(file.size)} bytes. An image can be at most 1 MB (${BYTES.format(MAXIMUM_PUBLICATION_IMAGE_BYTES)} bytes).`;
  }
  return null;
}

/**
 * An object URL for the page's picture. It is read from the public address
 * whenever its SHA-256 changes, with `cache: 'no-cache'`: that address lets
 * the browser cache a picture for 5 minutes, so the browser revalidates its
 * copy with API v2 instead of showing the previous picture. The previous
 * picture shows until the new one is read. Null when the page has none, or
 * it can't be read.
 */
export function usePictureAddress(countryId: string, userReportId: string, sha256: string | null) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);

  useEffect(() => {
    if (sha256 === null) {
      setObjectUrl(null);
      return undefined;
    }
    const reading = new AbortController();
    fetch(publishedReportImagePath(countryId, userReportId), {
      cache: 'no-cache',
      signal: reading.signal,
    })
      .then((response) => (response.ok ? response.blob() : null))
      .then((picture) => {
        if (!reading.signal.aborted) {
          setObjectUrl(picture === null ? null : URL.createObjectURL(picture));
        }
      })
      .catch(() => {
        if (!reading.signal.aborted) {
          setObjectUrl(null);
        }
      });
    return () => reading.abort();
  }, [countryId, userReportId, sha256]);

  // Each object URL is revoked once another replaces it, and on unmount.
  useEffect(
    () => () => {
      if (objectUrl !== null) {
        URL.revokeObjectURL(objectUrl);
      }
    },
    [objectUrl]
  );

  return objectUrl;
}

/**
 * The public page's cover image (Anthony's "Cover image" section of
 * 2026-12-22), which shows at the top of the page, on its card on the
 * research page and when the page is shared: the current one, and the means
 * to upload another from a file or remove it. Each change is saved at once.
 */
export default function PublicationPictureField({
  countryId,
  userReportId,
  image,
  shownPicture,
}: PublicationPictureFieldProps) {
  const client = useV2ReportClient();
  const queryClient = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [refusal, setRefusal] = useState<string | null>(null);

  const change = useMutation({
    mutationFn: async (picture: File | null) => {
      if (picture === null) {
        await removePublicationImage(client, countryId, userReportId);
      } else {
        await uploadPublicationImage(client, countryId, userReportId, picture);
      }
    },
    onMutate: () => setRefusal(null),
    onError: (error) => setRefusal(error instanceof Error ? error.message : String(error)),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: publicationKeys.one(countryId, userReportId) }),
  });

  const choose = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // So that choosing the same file again still counts as a choice.
    event.target.value = '';
    if (!file) {
      return;
    }
    const reason = pictureRefusal(file);
    if (reason !== null) {
      change.reset();
      setRefusal(reason);
      return;
    }
    change.mutate(file);
  };

  return (
    <PublicationField
      label="Image"
      error={refusal}
      hint="A PNG, JPEG or WebP of up to 1 MB. It shows at the top of the page, on its card on the research page, and when the page is shared."
    >
      {(field) => (
        <Stack gap="xs">
          {/* The label opens the file dialog through this input; keyboards and
              screen readers use the button below, which opens it too. */}
          <input
            {...field}
            ref={fileInput}
            type="file"
            accept={PUBLICATION_IMAGE_MEDIA_TYPES.join(',')}
            className="tw:sr-only"
            tabIndex={-1}
            aria-hidden
            disabled={change.isPending}
            onChange={choose}
          />
          {shownPicture && (
            <img
              src={shownPicture}
              alt={PICTURE_ALT}
              className="tw:w-full tw:rounded-md tw:border tw:object-cover"
              style={{ aspectRatio: '16 / 9' }}
            />
          )}
          <Group gap="sm">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={change.isPending}
              aria-describedby={field['aria-describedby']}
              onClick={() => fileInput.current?.click()}
            >
              {change.isPending && change.variables !== null ? 'Uploading…' : 'Upload an image'}
            </Button>
            {image && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={change.isPending}
                onClick={() => change.mutate(null)}
              >
                {change.isPending && change.variables === null ? 'Removing…' : 'Remove'}
              </Button>
            )}
          </Group>
          {/* Always present, so that screen readers announce a change of text. */}
          <Text role="status" size="xs" style={{ margin: 0, color: colors.text.secondary }}>
            {change.isSuccess &&
              (change.variables === null ? 'The image is removed.' : 'The image is uploaded.')}
          </Text>
        </Stack>
      )}
    </PublicationField>
  );
}
