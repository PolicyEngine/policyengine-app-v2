import { useEffect, useRef, useState } from 'react';
import {
  IconCheck,
  IconExternalLink,
  IconPencil,
  IconRefresh,
  IconWorldOff,
  IconWorldUpload,
} from '@tabler/icons-react';
import { useMutation, useMutationState, useQueryClient } from '@tanstack/react-query';
import {
  readsV2Report,
  reportLinkPath,
  type FlagshipReportRecord,
} from '@/api/flagshipReportStore';
import { publicationKeys, usePublication, withdrawPublication } from '@/api/v2Publications';
import { isV2ApiError } from '@/api/v2UserClient';
import MinimumUserType from '@/components/auth/MinimumUserType';
import PublicationQuestion, {
  TAKE_DOWN_DESCRIPTION,
} from '@/components/flagship/publishedReport/PublicationQuestion';
import { Button, Group } from '@/components/ui';
import { useAppNavigate } from '@/contexts/NavigationContext';
import { useV2ReportClient } from '@/hooks/useV2Reports';
import { publishedReportPath } from '@/libs/flagship/publishedReportAddress';

interface PublishReportButtonProps {
  countryId: string;
  /** The page's link: the saved report's user-report association. */
  userReportId: string;
  /** The session's own record of the saved report; null when someone else owns it. */
  ownRecord: FlagshipReportRecord | null;
  /** False for a report that can't be published: only a public page it already has shows its controls. */
  offersPublish?: boolean;
}

/**
 * On a report's page, for its owner when they are an author or an admin:
 * "Publish", or, once the report is published, "Edit public page" and a link
 * to the public page; the author's page has "Take down the page". An owner
 * below author whose report has a public page, such as an author who was
 * demoted, gets "Take down the public page" in their place, as API v2 lets
 * any owner take their page down. Nothing shows for anyone else, nor for a
 * saved report that names only an API v1 report, which can't be published,
 * nor until the page's state is known, so the label never switches under
 * the reader.
 */
export default function PublishReportButton({
  countryId,
  userReportId,
  ownRecord,
  offersPublish = true,
}: PublishReportButtonProps) {
  if (!ownRecord || !readsV2Report(ownRecord)) {
    return null;
  }
  return (
    // A signed-out reader can't have published: only a signed-in author can.
    <MinimumUserType minimum="standard">
      <MinimumUserType
        minimum="author"
        fallback={<OwnersTakeDown countryId={countryId} userReportId={userReportId} />}
      >
        <PublicationControls
          countryId={countryId}
          userReportId={userReportId}
          offersPublish={offersPublish}
        />
      </MinimumUserType>
    </MinimumUserType>
  );
}

/**
 * The key of a page's take-down request. The request, its state and its
 * outcome live in the query client under it, not in the button, which the
 * economy report's page draws anew when its run finishes.
 */
const takeDownKey = (countryId: string, userReportId: string) =>
  ['v2-publication-take-down', countryId, userReportId] as const;

/**
 * Take-downs whose outcome has just arrived and has yet to be shown, by
 * country and association: the note then takes the focus, or the question
 * opens with the failure, once, in the button drawn at that moment. Kept
 * outside the components, which the economy report's page may draw anew in
 * between; a button drawn later shows the outcome without either.
 */
const justTakenDown = new Set<string>();
const justFailed = new Set<string>();
const pageName = (countryId: string, userReportId: string) => `${countryId}/${userReportId}`;

/**
 * For an owner below author: "Take down the public page" while the report
 * has one, and, once this browser took it down, a note that says so.
 */
function OwnersTakeDown({
  countryId,
  userReportId,
}: Pick<PublishReportButtonProps, 'countryId' | 'userReportId'>) {
  // A failed read shows nothing: such an owner rarely has a public page.
  const { data: publication } = usePublication(countryId, userReportId);
  const takenDown =
    useMutationState({
      filters: { mutationKey: takeDownKey(countryId, userReportId), status: 'success' },
    }).length > 0;
  if (publication) {
    return <TakeDownButton countryId={countryId} userReportId={userReportId} />;
  }
  return takenDown ? <TakenDownNote countryId={countryId} userReportId={userReportId} /> : null;
}

/**
 * Says that the page is taken down, in place of the button, on a light
 * background that reads on the economy report's dark cover and on a white
 * page. Just after the take-down it takes the focus, if the focus went with
 * the button, without scrolling the page.
 */
function TakenDownNote({
  countryId,
  userReportId,
}: Pick<PublishReportButtonProps, 'countryId' | 'userReportId'>) {
  const note = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const focusLost = document.activeElement === null || document.activeElement === document.body;
    if (justTakenDown.delete(pageName(countryId, userReportId)) && focusLost) {
      note.current?.focus({ preventScroll: true });
    }
  }, [countryId, userReportId]);
  return (
    <span
      ref={note}
      role="status"
      tabIndex={-1}
      className="tw:inline-flex tw:items-center tw:gap-1.5 tw:rounded-md tw:bg-gray-100 tw:px-3 tw:py-1.5 tw:text-sm tw:text-gray-900"
    >
      <IconCheck aria-hidden size={16} />
      The public page is taken down.
    </span>
  );
}

function PublicationControls({
  countryId,
  userReportId,
  offersPublish,
}: Pick<PublishReportButtonProps, 'countryId' | 'userReportId' | 'offersPublish'>) {
  const nav = useAppNavigate();
  const { data: publication, isError, refetch } = usePublication(countryId, userReportId);
  if (publication === undefined) {
    return isError ? (
      <Button variant="secondary" size="sm" onClick={() => void refetch()}>
        <IconRefresh aria-hidden />
        Could not check the public page. Try again
      </Button>
    ) : null;
  }
  const openAuthorsPage = () => nav.push(`${reportLinkPath(countryId, userReportId)}/publish`);
  if (publication === null) {
    return offersPublish ? (
      <Button variant="secondary" size="sm" onClick={openAuthorsPage}>
        <IconWorldUpload aria-hidden />
        Publish
      </Button>
    ) : null;
  }
  return (
    <Group gap="sm" wrap="wrap">
      <Button variant="secondary" size="sm" onClick={openAuthorsPage}>
        <IconPencil aria-hidden />
        Edit public page
      </Button>
      <Button asChild variant="secondary" size="sm">
        <a
          href={publishedReportPath(countryId, publication.slug)}
          target="_blank"
          rel="noopener noreferrer"
        >
          <IconExternalLink aria-hidden />
          Open public page
        </a>
      </Button>
    </Group>
  );
}

/**
 * Deletes the public page once its owner says so; the saved report stays.
 * The question shows a failure on its own white background, not on the
 * page's, and opens again for one that comes after it was closed.
 */
function TakeDownButton({
  countryId,
  userReportId,
}: Pick<PublishReportButtonProps, 'countryId' | 'userReportId'>) {
  const client = useV2ReportClient();
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const publicationKey = publicationKeys.one(countryId, userReportId);
  const mutationKey = takeDownKey(countryId, userReportId);
  const page = pageName(countryId, userReportId);
  const takingDown = useMutation({
    mutationKey,
    // Kept for the browser's session, not TanStack Query's five minutes, so
    // that the note doesn't go, and a failure stays until it is answered.
    gcTime: Infinity,
    // Sent even when the browser counts itself offline, to fail in the
    // question rather than wait there unseen.
    networkMode: 'always',
    mutationFn: async () => {
      try {
        await withdrawPublication(client, countryId, userReportId);
      } catch (error) {
        // Gone already, as when taken down in another tab: what was asked for.
        if (!isV2ApiError(error, 404)) {
          throw error;
        }
      }
    },
    // On the query client and outside the components, which outlive a button drawn anew.
    onSuccess: () => {
      justTakenDown.add(page);
      queryClient.setQueryData(publicationKey, null);
    },
    onError: () => {
      justFailed.add(page);
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: publicationKey }),
  });
  // The newest take-down of this page, sent by this button or by one drawn before it.
  const newest = useMutationState({
    filters: { mutationKey },
    select: (mutation) => mutation.state.status,
  }).at(-1);
  const sending = newest === 'pending';
  const failed = newest === 'error';
  useEffect(() => {
    // A failure that arrives after the question closed opens it again.
    if (failed && justFailed.delete(page)) {
      setAsking(true);
    }
  }, [failed, page]);
  /** Forgets finished take-downs, so a failure shows until the owner answers it. */
  const forgetFinished = () => {
    justFailed.delete(page);
    takingDown.reset();
    const mutations = queryClient.getMutationCache();
    for (const mutation of mutations.findAll({ mutationKey })) {
      if (mutation.state.status !== 'pending') {
        mutations.remove(mutation);
      }
    }
  };
  return (
    <>
      {/* Unavailable, not disabled, while the request is out: the focus can come back to it. */}
      <Button
        ref={button}
        variant="secondary"
        size="sm"
        aria-disabled={sending}
        className="tw:aria-disabled:cursor-not-allowed tw:aria-disabled:opacity-50"
        onClick={() => {
          if (!sending) {
            forgetFinished();
            setAsking(true);
          }
        }}
      >
        <IconWorldOff aria-hidden />
        Take down the public page
      </Button>
      <PublicationQuestion
        open={asking}
        title="Take down the public page?"
        description={TAKE_DOWN_DESCRIPTION}
        cancelLabel="Cancel"
        confirmLabel="Take down the public page"
        busy={sending}
        errorMessage={failed ? 'Could not take down the public page. Try again.' : null}
        onCancel={() => {
          setAsking(false);
          forgetFinished();
        }}
        onConfirm={() => {
          if (!sending) {
            forgetFinished();
            setAsking(true);
            takingDown.mutate();
          }
        }}
        onCloseAutoFocus={(event) => {
          // The question has no trigger to give the focus back to. Once the
          // page is taken down the button is gone, and the note that
          // replaces it takes the focus.
          event.preventDefault();
          if (button.current?.isConnected) {
            button.current.focus();
          }
        }}
      />
    </>
  );
}
