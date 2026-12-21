import { IconExternalLink, IconPencil, IconRefresh, IconWorldUpload } from '@tabler/icons-react';
import {
  readsV2Report,
  reportLinkPath,
  type FlagshipReportRecord,
} from '@/api/flagshipReportStore';
import { usePublication } from '@/api/v2Publications';
import MinimumUserType from '@/components/auth/MinimumUserType';
import { Button, Group } from '@/components/ui';
import { useAppNavigate } from '@/contexts/NavigationContext';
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
 * to the public page. Nothing shows for anyone else, nor for a saved report
 * that names only an API v1 report, which can't be published, nor until the
 * page's state is known, so the label never switches under the reader.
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
    <MinimumUserType minimum="author">
      <PublicationControls countryId={countryId} userReportId={userReportId} />
    </MinimumUserType>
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
