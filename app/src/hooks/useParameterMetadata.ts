import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import type { MetadataState } from '@/types/metadata';
import type { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';

export interface ParameterMetadataState {
  parameters: ParameterMetadataCollection;
  isReady: boolean;
  error?: string;
}

/** Parsing v1 policies requires the country's full parameter set, not the on-demand catalog. */
export function getParameterMetadataState(
  metadata: MetadataState,
  countryId: string
): ParameterMetadataState {
  return {
    parameters: metadata.parameters,
    ...(metadata.error && !metadata.loading ? { error: metadata.error } : {}),
    isReady:
      metadata.currentCountry === countryId &&
      (metadata.routes ?? 'v1') === 'v1' &&
      metadata.loading === false &&
      metadata.error === null &&
      metadata.version !== null,
  };
}

/** Subscribe to the parameter metadata required to parse policies for one country. */
export function useParameterMetadata(countryId: string): ParameterMetadataState {
  const metadata = useSelector((state: RootState) => state.metadata);
  return getParameterMetadataState(metadata, countryId);
}
