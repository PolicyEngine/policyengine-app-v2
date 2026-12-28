import { beforeEach, describe, expect, test } from 'vitest';
import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import { clearDraftReform, getDraftReform } from '@/libs/draftReform';
import type { ReportBaselineStatus } from '@/libs/flagship/reportBaseline';
import { loadReportIntoDraft } from '@/libs/flagship/reportToChange';

const OWN_RECORD = {
  id: 'lfr-family',
  countryId: 'us',
  title: 'Family credit',
  apiReportId: '902',
  reformId: 'rf-family',
  createdAt: '2026-12-01T00:00:00.000Z',
} as FlagshipReportRecord;

function openInBuild(baselineStatus: ReportBaselineStatus) {
  loadReportIntoDraft(
    {
      countryId: 'us',
      title: 'Family credit',
      year: 2026,
      provisions: [
        {
          path: 'gov.irs.income.exemption.amount',
          breadcrumb: 'IRS → Income → Exemption → Amount',
          unit: 'currency-USD',
          baselineValue: 5000,
          value: 6000,
        },
      ],
      baselineStatus,
      ownRecord: OWN_RECORD,
    },
    { name: 'Family credit' }
  );
}

describe('loadReportIntoDraft', () => {
  beforeEach(() => {
    localStorage.clear();
    clearDraftReform();
  });

  test("given the reader's own report then Build can update it", () => {
    openInBuild('ready');

    expect(getDraftReform()).toMatchObject({
      editingReformId: 'rf-family',
      report: { id: 'lfr-family', name: 'Family credit', reformId: 'rf-family' },
    });
  });

  test.each(['error', 'loading'] as const)(
    "given the comparison's status is %s then Build changes neither the report nor its saved reform",
    (baselineStatus) => {
      openInBuild(baselineStatus);

      expect(getDraftReform()?.provisions).toHaveLength(1);
      expect(getDraftReform()?.report).toBeUndefined();
      expect(getDraftReform()?.editingReformId).toBeUndefined();
    }
  );
});
