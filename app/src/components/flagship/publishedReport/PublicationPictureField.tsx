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
function usePictureAddress(countryId: string, userReportId: string, sha256: string | null) {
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

/** An object URL for a file the author chose, revoked once another replaces it, and on unmount. */
function useFileAddress(file: File | null) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  useEffect(() => {
    if (file === null) {
      setObjectUrl(null);
      return undefined;
    }
    const address = URL.createObjectURL(file);
    setObjectUrl(address);
    return () => URL.revokeObjectURL(address);
  }, [file]);
  return objectUrl;
}

/** A change to the page's picture: a file to upload, or null to remove it. */
interface PictureChange {
  picture: File | null;
  /** Sent right after the page's first publication, with the file chosen before it. */
  afterPublishing: boolean;
}

/** The page's cover image as `PublicationPictureField` shows it, and its means to change it. */
export interface CoverImage {
  /** The picture to show: the one chosen before publishing, or the page's own copy; null for none. */
  shownPicture: string | null;
  /** Whether there is a picture to remove. */
  hasPicture: boolean;
  /** What is being sent to API v2, if anything. */
  sending: 'upload' | 'removal' | null;
  /** Why the last choice or change failed; null when it didn't. */
  refusal: string | null;
  /** What the last change did, for screen readers and the eye. */
  status: string | null;
  /** Whether the last change removed the picture. */
  removed: boolean;
  /** Whether a picture chosen before publishing waits for "Publish", and leaving would lose it. */
  waiting: boolean;
  choose: (file: File) => void;
  remove: () => void;
}

interface CoverImageOptions {
  countryId: string;
  userReportId: string;
  /** The page's picture, as its publication names it; null when it has none. */
  image: PublishedImage | null;
  published: boolean;
  /** Called when the picture chosen before publishing is refused once the page is published. */
  onRefusedAfterPublishing: () => void;
}

/**
 * The page's cover image, for the author's page, which holds it so that it
 * outlives the "Cover image" section closing or the full preview, while a
 * request is out. Before the page's first publication API v2 has nowhere to
 * keep a picture, so a chosen one is kept here, shown, and uploaded by
 * `uploadChosen` once "Publish" has succeeded.
 */
export function useCoverImage({
  countryId,
  userReportId,
  image,
  published,
  onRefusedAfterPublishing,
}: CoverImageOptions) {
  const client = useV2ReportClient();
  const queryClient = useQueryClient();
  const [refusal, setRefusal] = useState<string | null>(null);
  const [chosen, setChosen] = useState<File | null>(null);
  // Uploaded after "Publish": shown until the page's own copy is read.
  const [chosenUploaded, setChosenUploaded] = useState(false);
  const chosenAddress = useFileAddress(chosen);
  const pageAddress = usePictureAddress(countryId, userReportId, image?.sha256 ?? null);
  useEffect(() => {
    if (chosenUploaded && pageAddress !== null) {
      setChosen(null);
      setChosenUploaded(false);
    }
  }, [chosenUploaded, pageAddress]);

  const change = useMutation({
    mutationFn: async ({ picture }: PictureChange) => {
      if (picture === null) {
        await removePublicationImage(client, countryId, userReportId);
      } else {
        await uploadPublicationImage(client, countryId, userReportId, picture);
      }
    },
    onMutate: () => setRefusal(null),
    // TanStack Query gives a request that is out the options of each new
    // render, so these see the page as it is when the request ends.
    onSuccess: (_result, { afterPublishing }) => {
      if (afterPublishing) {
        setChosenUploaded(true);
      }
    },
    onError: (error, { afterPublishing }) => {
      const message = error instanceof Error ? error.message : String(error);
      setRefusal(
        afterPublishing
          ? `The page is published, but its image wasn't uploaded. ${message}`
          : message
      );
      if (afterPublishing) {
        setChosen(null);
        onRefusedAfterPublishing();
      }
    },
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: publicationKeys.one(countryId, userReportId),
      }),
  });

  // Taken down, the page loses its picture with it: what was said of the
  // last change no longer holds.
  const wasPublished = useRef(published);
  const { reset: forgetChange } = change;
  useEffect(() => {
    if (wasPublished.current && !published) {
      forgetChange();
      setRefusal(null);
      setChosen(null);
      setChosenUploaded(false);
    }
    wasPublished.current = published;
  }, [published, forgetChange]);
  const sending = change.isPending
    ? change.variables.picture === null
      ? ('removal' as const)
      : ('upload' as const)
    : null;

  const choose = (file: File) => {
    if (sending) {
      return;
    }
    const reason = pictureRefusal(file);
    change.reset();
    setRefusal(reason);
    if (reason !== null) {
      return;
    }
    if (published) {
      change.mutate({ picture: file, afterPublishing: false });
    } else {
      setChosen(file);
    }
  };
  const remove = () => {
    if (sending) {
      return;
    }
    change.reset();
    setRefusal(null);
    if (published) {
      change.mutate({ picture: null, afterPublishing: false });
    } else {
      setChosen(null);
    }
  };
  /** Uploads the picture chosen before the page's first publication, if any. */
  const uploadChosen = () => {
    if (chosen !== null) {
      change.mutate({ picture: chosen, afterPublishing: true });
    }
  };

  const status = change.isSuccess
    ? change.variables.picture === null
      ? 'The image is removed.'
      : 'The image is uploaded.'
    : !published && chosen !== null
      ? 'The image is uploaded when you publish the page.'
      : null;

  const coverImage: CoverImage = {
    shownPicture: chosen !== null ? chosenAddress : pageAddress,
    hasPicture: chosen !== null || (published && image !== null),
    sending,
    refusal,
    status,
    removed: change.isSuccess && change.variables.picture === null,
    waiting: !published && chosen !== null,
    choose,
    remove,
  };
  return { coverImage, uploadChosen };
}

/**
 * The public page's cover image (Anthony's "Cover image" section of
 * 2026-12-22), which shows at the top of the page: the current one, and the
 * means to upload another from a file or remove it. Once the page is
 * published each change is saved at once; before, the chosen file waits for
 * "Publish". Its buttons stay focusable while a request is out, marked
 * unavailable, so that the focus has somewhere to stay.
 */
export default function PublicationPictureField({ coverImage }: { coverImage: CoverImage }) {
  const { shownPicture, hasPicture, sending, refusal, status, removed, choose, remove } =
    coverImage;
  const fileInput = useRef<HTMLInputElement>(null);
  const uploadButton = useRef<HTMLButtonElement>(null);
  const hadPicture = useRef(hasPicture);
  useEffect(() => {
    // "Remove" goes with the picture it removed: the focus goes to "Upload
    // an image", if it went with it.
    const focusLost = document.activeElement === null || document.activeElement === document.body;
    if (hadPicture.current && !hasPicture && removed && focusLost) {
      uploadButton.current?.focus({ preventScroll: true });
    }
    hadPicture.current = hasPicture;
  }, [hasPicture, removed]);

  const chooseFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // So that choosing the same file again still counts as a choice.
    event.target.value = '';
    if (file) {
      choose(file);
    }
  };

  return (
    <PublicationField
      label="Image"
      error={refusal}
      hint="A PNG, JPEG or WebP of up to 1 MB. It shows at the top of the page."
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
            disabled={sending !== null}
            onChange={chooseFile}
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
              ref={uploadButton}
              type="button"
              variant="outline"
              size="sm"
              aria-disabled={sending !== null}
              className="tw:aria-disabled:cursor-not-allowed tw:aria-disabled:opacity-50"
              aria-describedby={field['aria-describedby']}
              onClick={() => {
                if (sending === null) {
                  fileInput.current?.click();
                }
              }}
            >
              {sending === 'upload' ? 'Uploading…' : 'Upload an image'}
            </Button>
            {hasPicture && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-disabled={sending !== null}
                className="tw:aria-disabled:cursor-not-allowed tw:aria-disabled:opacity-50"
                onClick={remove}
              >
                {sending === 'removal' ? 'Removing…' : 'Remove'}
              </Button>
            )}
          </Group>
          {/* Always present, so that screen readers announce a change of text. */}
          <Text role="status" size="xs" style={{ margin: 0, color: colors.text.secondary }}>
            {status}
          </Text>
        </Stack>
      )}
    </PublicationField>
  );
}
