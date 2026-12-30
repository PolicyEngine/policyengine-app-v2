import type { Reform } from '@/types/ingredients/Reform';

/**
 * Saves "Plan B" in this browser, for a report to be compared with, archived
 * when asked. It names no policy, so nothing is requested for it. Returns its ID.
 */
export function saveComparedReform({ archived }: { archived: boolean }): string {
  const planB: Reform = {
    id: 'rf-plan-b',
    countryId: 'us',
    label: 'Plan B',
    policyId: null,
    parameters: [
      {
        name: 'gov.irs.credits.ctc.amount.base[0].amount',
        values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 2250 }],
      },
    ],
    baseline: 'current-law',
    provenance: { source: 'manual' },
    createdAt: '2026-12-01T12:00:00.000Z',
    updatedAt: '2026-12-01T12:00:00.000Z',
    ...(archived ? { archived: true } : {}),
  };
  localStorage.setItem('reforms', JSON.stringify([planB]));
  return planB.id!;
}
