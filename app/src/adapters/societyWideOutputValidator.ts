import type { SocietyWideReportOutput } from '@/api/societyWideCalculation';

export const MISSING_RESULT_MESSAGE = 'The report finished without a result.';

function isRecord(value: unknown): boolean {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/** Only require the objects read by reportMetrics. Each chart checks its own inputs. */
export function isValidSocietyWideOutput(value: unknown): value is SocietyWideReportOutput {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const { budget, intra_decile, poverty } = value as Partial<SocietyWideReportOutput>;
  return isRecord(budget) && isRecord(intra_decile?.all) && isRecord(poverty?.poverty?.child);
}
