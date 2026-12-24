import { render, screen, userEvent } from '@test-utils';
import { describe, expect, test } from 'vitest';
import ArchivedReportNotice, {
  ArchiveReportButton,
} from '@/components/flagship/report/ArchivedReportNotice';
import {
  ARCHIVE_TEXT,
  ARCHIVED_REPORT_RECORD,
  archiveReportMock,
  LISTED_REPORT_RECORD,
} from '@/tests/fixtures/hooks/useArchiveReportMocks';

describe('ArchivedReportNotice', () => {
  test('given its owner reads an archived report then it says they archived it, with a way to bring it back', async () => {
    // Given
    const user = userEvent.setup();
    const archive = archiveReportMock();
    render(<ArchivedReportNotice archived ownRecord={ARCHIVED_REPORT_RECORD} archive={archive} />);

    // When
    await user.click(screen.getByRole('button', { name: 'Bring back' }));

    // Then
    expect(screen.getByRole('status')).toHaveTextContent(ARCHIVE_TEXT.OWNER_NOTICE);
    expect(archive.setArchived).toHaveBeenCalledWith(ARCHIVED_REPORT_RECORD, false);
  });

  test('given another reader of an archived report then it says its owner archived it, with no button', () => {
    // When
    render(<ArchivedReportNotice archived ownRecord={null} archive={archiveReportMock()} />);

    // Then
    expect(screen.getByRole('status')).toHaveTextContent(ARCHIVE_TEXT.READER_NOTICE);
    expect(screen.queryByText(ARCHIVE_TEXT.OWNER_NOTICE)).not.toBeInTheDocument();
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

  test('given a bring-back still saving then its button waits', () => {
    // When
    render(
      <ArchivedReportNotice
        archived
        ownRecord={ARCHIVED_REPORT_RECORD}
        archive={archiveReportMock({ pendingRecordIds: [ARCHIVED_REPORT_RECORD.id] })}
      />
    );

    // Then
    expect(screen.getByRole('button', { name: 'Bring back' })).toBeDisabled();
  });

  test('given a bring-back that failed then it says so, and the report still reads as archived', () => {
    // When
    render(
      <ArchivedReportNotice
        archived
        ownRecord={ARCHIVED_REPORT_RECORD}
        archive={archiveReportMock({
          failed: { recordId: ARCHIVED_REPORT_RECORD.id, archived: false },
        })}
      />
    );

    // Then
    expect(screen.getByRole('alert')).toHaveTextContent(ARCHIVE_TEXT.BRING_BACK_FAILED);
    expect(screen.getByRole('status')).toHaveTextContent(ARCHIVE_TEXT.OWNER_NOTICE);
  });

  test('given an archive that failed then it says so where the notice would be', () => {
    // When
    render(
      <ArchivedReportNotice
        archived={false}
        ownRecord={LISTED_REPORT_RECORD}
        archive={archiveReportMock({
          failed: { recordId: LISTED_REPORT_RECORD.id, archived: true },
        })}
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
        archive={archiveReportMock({
          failed: { recordId: ARCHIVED_REPORT_RECORD.id, archived: true },
        })}
      />
    );

    // Then
    expect(container).toBeEmptyDOMElement();
  });
});

describe('ArchiveReportButton', () => {
  test('given its owner reads a report that is not archived then Archive archives it', async () => {
    // Given
    const user = userEvent.setup();
    const archive = archiveReportMock();
    render(<ArchiveReportButton ownRecord={LISTED_REPORT_RECORD} archive={archive} />);

    // When
    await user.click(screen.getByRole('button', { name: 'Archive' }));

    // Then
    expect(archive.setArchived).toHaveBeenCalledWith(LISTED_REPORT_RECORD, true);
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
