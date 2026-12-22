import { useState } from 'react';
import {
  IconExternalLink,
  IconPencil,
  IconRefresh,
  IconWorldOff,
  IconWorldUpload,
} from '@tabler/icons-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  readsV2Report,
  reportLinkPath,
  type FlagshipReportRecord,
} from '@/api/flagshipReportStore';
import { publicationKeys, usePublication, withdrawPublication } from '@/api/v2Publications';
import MinimumUserType from '@/components/auth/MinimumUserType';
import PublicationQuestion, {
  TAKE_DOWN_DESCRIPTION,
} from '@/components/flagship/publishedReport/PublicationQuestion';
import { Button, Group, Text } from '@/components/ui';
import { useAppNavigate } from '@/contexts/NavigationContext';
import { colors } from '@/designTokens';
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
  return publication ? <TakeDownButton countryId={countryId} userReportId={userReportId} /> : null;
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

/** Deletes the public page once its owner says so; the saved report stays. */
function TakeDownButton({
  countryId,
  userReportId,
}: Pick<PublishReportButtonProps, 'countryId' | 'userReportId'>) {
  const client = useV2ReportClient();
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState(false);
  const publicationKey = publicationKeys.one(countryId, userReportId);
  const takingDown = useMutation({
    mutationFn: () => withdrawPublication(client, countryId, userReportId),
    onSuccess: () => queryClient.setQueryData(publicationKey, null),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: publicationKey }),
  });
  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        disabled={takingDown.isPending}
        onClick={() => setAsking(true)}
      >
        <IconWorldOff aria-hidden />
        Take down the public page
      </Button>
      {takingDown.isError && (
        <Text role="alert" size="sm" style={{ color: colors.error }}>
          Could not take down the public page. Try again.
        </Text>
      )}
      <PublicationQuestion
        open={asking}
        title="Take down the public page?"
        description={TAKE_DOWN_DESCRIPTION}
        cancelLabel="Cancel"
        confirmLabel="Take down the public page"
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          if (!takingDown.isPending) {
            takingDown.mutate();
          }
        }}
      />
    </>
  );
}
