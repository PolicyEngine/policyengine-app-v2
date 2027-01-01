import type { PolicyEngineBundle } from '@/api/societyWideCalculation';

/** Prefer the receipt closest to the result. Never combine different runs' identifiers. */
export function recordedBundle(...sources: unknown[]): PolicyEngineBundle | undefined {
  for (const source of sources) {
    if (source && typeof source === 'object' && 'policyengine_bundle' in source) {
      const bundle = source.policyengine_bundle;
      if (bundle && typeof bundle === 'object' && !Array.isArray(bundle)) {
        return bundle as PolicyEngineBundle;
      }
    }
  }
  return undefined;
}

/**
 * The receipt of a report on a dataset. An economy result names its model and
 * data releases itself: they fill a receipt that names no data release, or
 * stand in for one that is missing.
 */
export function economyRelease(
  bundle: PolicyEngineBundle | undefined,
  result: unknown
): PolicyEngineBundle | undefined {
  if (bundle?.data_version || !result || typeof result !== 'object') {
    return bundle;
  }
  const { model_version, data_version } = result as PolicyEngineBundle;
  if (!data_version) {
    return bundle;
  }
  return { ...bundle, model_version: bundle?.model_version ?? model_version, data_version };
}

/**
 * Show known release fields only. Keep new identifiers on the original receipt.
 * A household calculation uses no dataset, so its text leaves out the fields
 * that describe one.
 */
export function releaseText(
  bundle?: PolicyEngineBundle | null,
  { usesDataset = true }: { usesDataset?: boolean } = {}
): string {
  if (!bundle) {
    return '';
  }
  const fields = [
    [bundle.model_package || 'Model', bundle.model_version],
    ...(usesDataset
      ? [
          [bundle.data_package || 'Data', bundle.data_version],
          ['Dataset', bundle.dataset],
          ['Artifact', bundle.dataset_artifact ?? bundle.artifact_id],
          ['Dataset revision', bundle.dataset_revision],
        ]
      : []),
    ['Manifest revision', bundle.manifest_revision],
    ['Manifest', bundle.manifest_id],
    ['Bundle', bundle.bundle_id],
  ];
  return fields
    .filter(([, value]) => typeof value === 'string' || typeof value === 'number')
    .map(([label, value]) => `${label} ${value}`)
    .join(', ');
}
