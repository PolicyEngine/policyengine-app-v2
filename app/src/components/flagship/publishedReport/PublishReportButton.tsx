import { useRef, useState } from 'react';
import {
  IconExternalLink,
  IconPencil,
  IconRefresh,
  IconWorldOff,
  IconWorldUpload,
} from '@tabler/icons-react';
import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';
import { createPortal } from 'react-dom';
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
        <PublicationControls countryId={countryId} userReportId={userReportId} />
      </MinimumUserType>
    </MinimumUserType>
  );
}

/** For an owner below author: "Take down the public page" while the report has one. */
function OwnersTakeDown({
  countryId,
  userReportId,
}: Pick<PublishReportButtonProps, 'countryId' | 'userReportId'>) {
  // A failed read shows nothing: such an owner rarely has a public page.
  const { data: publication } = usePublication(countryId, userReportId);
  const [takenDown, setTakenDown] = useState(false);
  return (
    <>
      {publication && (
        <TakeDownButton
          countryId={countryId}
          userReportId={userReportId}
          onTakenDown={() => setTakenDown(true)}
        />
      )}
      {/* Outside the row of buttons, which a page hides while it's empty. */}
      {takenDown &&
        createPortal(
          <p role="status" className="tw:sr-only">
            The public page is taken down.
          </p>,
          document.body
        )}
    </>
  );
}

function PublicationControls({
  countryId,
  userReportId,
}: Pick<PublishReportButtonProps, 'countryId' | 'userReportId'>) {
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
    return (
      <Button variant="secondary" size="sm" onClick={openAuthorsPage}>
        <IconWorldUpload aria-hidden />
        Publish
      </Button>
    );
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
 * The question stays open while the request is out and shows its failure,
 * on the question's white background, not on the page's.
 */
function TakeDownButton({
  countryId,
  userReportId,
  onTakenDown,
}: Pick<PublishReportButtonProps, 'countryId' | 'userReportId'> & {
  onTakenDown: () => void;
}) {
  const client = useV2ReportClient();
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const publicationKey = publicationKeys.one(countryId, userReportId);
  const mutationKey = ['v2-publication-take-down', countryId, userReportId];
  const takingDown = useMutation({
    mutationKey,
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
    onSuccess: () => {
      setAsking(false);
      onTakenDown();
      queryClient.setQueryData(publicationKey, null);
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: publicationKey }),
  });
  // The economy report's page draws this anew when its run finishes; a
  // request sent before then still counts.
  const sending = useIsMutating({ mutationKey }) > 0;
  const close = () => {
    setAsking(false);
    takingDown.reset();
  };
  return (
    <>
      <Button
        ref={button}
        variant="secondary"
        size="sm"
        disabled={sending}
        onClick={() => {
          takingDown.reset();
          setAsking(true);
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
        errorMessage={takingDown.isError ? 'Could not take down the public page. Try again.' : null}
        onCancel={close}
        onConfirm={() => {
          if (!sending) {
            takingDown.mutate();
          }
        }}
        onCloseAutoFocus={(event) => {
          // The question has no trigger to give the focus back to.
          event.preventDefault();
          if (button.current?.isConnected) {
            button.current.focus();
          }
        }}
      />
    </>
  );
}
