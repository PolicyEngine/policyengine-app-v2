import { render, screen, userEvent } from '@test-utils';
import { describe, expect, test } from 'vitest';
import ArchivedReportNotice, {
  ArchiveReportButton,
} from '@/components/flagship/report/ArchivedReportNotice';
import { answerArchiveQuestion } from '@/tests/fixtures/components/flagship/archiveQuestion';
import {
  ARCHIVE_TEXT,
  ARCHIVED_REPORT_RECORD,
  archiveReportMock,
  LISTED_REPORT_RECORD,
} from '@/tests/fixtures/hooks/useArchiveReportMocks';

describe('ArchivedReportNotice', () => {
  test('given its owner reads an archived report then it says only that they archived it, with no button', () => {
    // When
    render(
      <ArchivedReportNotice
        archived
        ownRecord={ARCHIVED_REPORT_RECORD}
        archive={archiveReportMock()}
      />
    );

    // Then
    expect(screen.getByRole('status')).toHaveTextContent(/^You archived this report\.$/);
    expect(screen.getByRole('status')).toHaveTextContent(ARCHIVE_TEXT.OWNER_NOTICE);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  test('given another reader of an archived report then it says only that its owner archived it, with no button', () => {
    // When
    render(<ArchivedReportNotice archived ownRecord={null} archive={archiveReportMock()} />);

    // Then
    expect(screen.getByRole('status')).toHaveTextContent(
      /^This report was archived by its owner\.$/
    );
    expect(screen.getByRole('status')).toHaveTextContent(ARCHIVE_TEXT.READER_NOTICE);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  test.each([
    ['its owner', LISTED_REPORT_RECORD],
    ['another reader', null],
  ])('given %s reads a report that is not archived then nothing shows', (_reader, ownRecord) => {
    // When
    const { container } = render(
      <ArchivedReportNotice archived={false} ownRecord={ownRecord} archive={archiveReportMock()} />
    );

    // Then
    expect(container).toBeEmptyDOMElement();
  });

  test('given an archive that failed then it says so where the notice would be', () => {
    // When
    render(
      <ArchivedReportNotice
        archived={false}
        ownRecord={LISTED_REPORT_RECORD}
        archive={archiveReportMock({ failedRecordId: LISTED_REPORT_RECORD.id })}
      />
    );

    // Then
    expect(screen.getByRole('alert')).toHaveTextContent(ARCHIVE_TEXT.ARCHIVE_FAILED);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  test("given another report's failure then nothing shows", () => {
    // When
    const { container } = render(
      <ArchivedReportNotice
        archived={false}
        ownRecord={LISTED_REPORT_RECORD}
        archive={archiveReportMock({ failedRecordId: ARCHIVED_REPORT_RECORD.id })}
      />
    );

    // Then
    expect(container).toBeEmptyDOMElement();
  });
});

describe('ArchiveReportButton', () => {
  test('given its owner reads a report that is not archived then Archive asks first, and archives it once confirmed', async () => {
    // Given
    const user = userEvent.setup();
    const archive = archiveReportMock();
    render(<ArchiveReportButton ownRecord={LISTED_REPORT_RECORD} archive={archive} />);

    // When
    await user.click(screen.getByRole('button', { name: 'Archive' }));

    // Then
    expect(screen.getByRole('alertdialog', { name: ARCHIVE_TEXT.QUESTION })).toBeInTheDocument();
    expect(archive.archiveReport).not.toHaveBeenCalled();

    // When
    await answerArchiveQuestion(user, 'Archive');

    // Then
    expect(archive.archiveReport).toHaveBeenCalledWith(LISTED_REPORT_RECORD);
  });

  test('given Cancel in the question Archive asks then nothing is archived', async () => {
    // Given
    const user = userEvent.setup();
    const archive = archiveReportMock();
    render(<ArchiveReportButton ownRecord={LISTED_REPORT_RECORD} archive={archive} />);
    await user.click(screen.getByRole('button', { name: 'Archive' }));

    // When
    await answerArchiveQuestion(user, 'Cancel');

    // Then
    expect(archive.archiveReport).not.toHaveBeenCalled();
  });

  test('given an archive still saving then the button waits', () => {
    // When
    render(
      <ArchiveReportButton
        ownRecord={LISTED_REPORT_RECORD}
        archive={archiveReportMock({ pendingRecordIds: [LISTED_REPORT_RECORD.id] })}
      />
    );

    // Then
    expect(screen.getByRole('button', { name: 'Archive' })).toBeDisabled();
  });

  test.each([
    ['an archived report', ARCHIVED_REPORT_RECORD],
    ["someone else's report", null],
  ])('given %s then there is no Archive', (_report, ownRecord) => {
    // When
    render(<ArchiveReportButton ownRecord={ownRecord} archive={archiveReportMock()} />);

    // Then
    expect(screen.queryByRole('button', { name: 'Archive' })).not.toBeInTheDocument();
  });
});
