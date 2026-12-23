import { useEffect, useRef, useState, type ChangeEvent, type RefObject } from 'react';
import { IconPlus, IconTrash } from '@tabler/icons-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { flushSync } from 'react-dom';
import type { components } from '@/api/publicApi/schema';
import { removePublicationImage, uploadPublicationImage } from '@/api/v2PublicationImages';
import { publicationKeys } from '@/api/v2Publications';
import PublicationField from '@/components/flagship/publishedReport/PublicationField';
import { Button, Stack } from '@/components/ui';
import { useV2ReportClient } from '@/hooks/useV2Reports';
import {
  MAXIMUM_PUBLICATION_IMAGE_BYTES,
  PUBLICATION_IMAGE_MEDIA_TYPES,
  publicationImageMediaType,
  publishedReportImagePath,
} from '@/libs/flagship/publishedReportImage';

type PublishedImage = components['schemas']['PublishedImageItem'];

const PICTURE_ALT = "The page's cover image";
const MEGABYTES = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * A size in MB of 1,048,576 bytes, the limit's own unit, rounded up to the
 * hundredth, so that a picture just over the limit never reads as 1.00 MB.
 */
function megabytes(bytes: number): string {
  return `${MEGABYTES.format(Math.ceil((bytes * 100) / MAXIMUM_PUBLICATION_IMAGE_BYTES) / 100)} MB`;
}

/** Why `file` can't be the page's picture; null when it can. */
function pictureRefusal(file: File): string | null {
  if (publicationImageMediaType(file.type) === null) {
    return `Choose a PNG, JPEG or WebP image. “${file.name}” is not one.`;
  }
  if (file.size > MAXIMUM_PUBLICATION_IMAGE_BYTES) {
    return `This image is ${megabytes(file.size)}. The maximum size for uploaded cover images is 1MB.`;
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
  /** Whether a picture chosen before publishing waits for "Publish", and leaving would lose it. */
  waiting: boolean;
  /** "Upload an image", which takes the focus when what had it goes. */
  uploadButton: RefObject<HTMLButtonElement | null>;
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
  const uploadButton = useRef<HTMLButtonElement>(null);
  const forgetChosen = () => {
    setChosen(null);
    setChosenUploaded(false);
  };

  const change = useMutation({
    mutationFn: async ({ picture }: PictureChange) => {
      if (picture === null) {
        await removePublicationImage(client, countryId, userReportId);
      } else {
        await uploadPublicationImage(client, countryId, userReportId, picture);
      }
    },
    onMutate: () => setRefusal(null),
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: publicationKeys.one(countryId, userReportId),
      }),
  });
  const refuse = (error: Error) => setRefusal(error.message);
  /**
   * Sends a change. What it says when it ends is given to this call, not to
   * `useMutation`: TanStack Query calls a call's own callbacks only while
   * the page still follows its request, so a request that a take-down
   * forgot (`reset`) says nothing when it ends.
   */
  const send = (
    picture: File | null,
    callbacks: { onSuccess?: () => void; onError: (error: Error) => void }
  ) => change.mutate({ picture }, callbacks);

  // Taken down, the page loses its picture with it: what was said of the
  // last change no longer holds, and a request that is out is forgotten.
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
      // The page's copy of the new picture replaces any picture still shown in its place.
      send(file, { onSuccess: forgetChosen, onError: refuse });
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
      send(null, { onSuccess: forgetChosen, onError: refuse });
    } else {
      setChosen(null);
    }
  };
  /** Uploads the picture chosen before the page's first publication, if any. */
  const uploadChosen = () => {
    if (chosen === null) {
      return;
    }
    send(chosen, {
      onSuccess: () => setChosenUploaded(true),
      onError: (error) => {
        // Its message is in the "Cover image" section, which may be closed
        // or hidden: the page shows it, and the focus goes beside it if the
        // view it was in went.
        flushSync(() => {
          setRefusal(`The page is published, but its image wasn't uploaded. ${error.message}`);
          setChosen(null);
          onRefusedAfterPublishing();
        });
        if (document.activeElement === null || document.activeElement === document.body) {
          uploadButton.current?.focus();
        }
      },
    });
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
    waiting: !published && chosen !== null,
    uploadButton,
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
  const { shownPicture, hasPicture, sending, refusal, status, uploadButton, choose, remove } =
    coverImage;
  const fileInput = useRef<HTMLInputElement>(null);
  const hadPicture = useRef(hasPicture);
  // Whether the author asked for the picture to go, until it goes or the request is refused.
  const removalAsked = useRef(false);
  useEffect(() => {
    // "Remove" goes with the picture it removed: the focus goes to "Upload
    // an image", if it went with it.
    const focusLost = document.activeElement === null || document.activeElement === document.body;
    if (hadPicture.current && !hasPicture && removalAsked.current && focusLost) {
      uploadButton.current?.focus({ preventScroll: true });
    }
    if (hadPicture.current !== hasPicture) {
      removalAsked.current = false;
    }
    hadPicture.current = hasPicture;
  }, [hasPicture, uploadButton]);
  useEffect(() => {
    if (refusal !== null) {
      removalAsked.current = false;
    }
  }, [refusal]);

  const chooseFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // So that choosing the same file again still counts as a choice.
    event.target.value = '';
    if (file) {
      choose(file);
    }
  };

  return (
    <PublicationField label="Image" error={refusal}>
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
          {/* Each button takes half the column (Anthony, 2026-12-22). */}
          <div className="tw:grid tw:grid-cols-2 tw:gap-sm">
            <Button
              ref={uploadButton}
              type="button"
              variant="outline"
              size="sm"
              aria-disabled={sending !== null}
              className="tw:w-full tw:aria-disabled:cursor-not-allowed tw:aria-disabled:opacity-50"
              aria-describedby={field['aria-describedby']}
              onClick={() => {
                if (sending === null) {
                  fileInput.current?.click();
                }
              }}
            >
              <IconPlus size={14} aria-hidden />
              {sending === 'upload' ? 'Uploading…' : 'Upload an image'}
            </Button>
            {hasPicture && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-disabled={sending !== null}
                className="tw:w-full tw:aria-disabled:cursor-not-allowed tw:aria-disabled:opacity-50"
                onClick={() => {
                  if (sending === null) {
                    removalAsked.current = true;
                  }
                  remove();
                }}
              >
                <IconTrash size={14} aria-hidden />
                {sending === 'removal' ? 'Removing…' : 'Remove'}
              </Button>
            )}
          </div>
          {/* For screen readers only, as the picture shows what changed
              (Anthony, 2026-12-22); always present, so that they announce a
              change of text. */}
          <p role="status" className="tw:sr-only">
            {status}
          </p>
        </Stack>
      )}
    </PublicationField>
  );
}
