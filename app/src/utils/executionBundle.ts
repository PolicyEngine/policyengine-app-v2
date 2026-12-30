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

/** Show known release fields only. Keep new identifiers on the original receipt. */
export function releaseText(bundle?: PolicyEngineBundle | null): string {
  if (!bundle) {
    return '';
  }
  const fields = [
    [bundle.model_package || 'Model', bundle.model_version],
    [bundle.data_package || 'Data', bundle.data_version],
    ['Dataset', bundle.dataset],
    ['Artifact', bundle.dataset_artifact ?? bundle.artifact_id],
    ['Dataset revision', bundle.dataset_revision],
    ['Manifest revision', bundle.manifest_revision],
    ['Manifest', bundle.manifest_id],
    ['Bundle', bundle.bundle_id],
  ];
  return fields
    .filter(([, value]) => typeof value === 'string' || typeof value === 'number')
    .map(([label, value]) => `${label} ${value}`)
    .join(', ');
}
