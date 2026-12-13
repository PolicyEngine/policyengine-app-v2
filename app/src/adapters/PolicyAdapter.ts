import { mergedParameterPaths, policyMissingParameters } from '@/libs/flagship/missingParameters';
import { Policy } from '@/types/ingredients/Policy';
import type { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';
import { PolicyMetadata } from '@/types/metadata/policyMetadata';
import { PolicyCreationPayload } from '@/types/payloads';
import { convertParametersToPolicyJson, convertPolicyJsonToParameters } from './conversionHelpers';

/**
 * Adapter for converting between Policy and API formats
 */
export class PolicyAdapter {
  /**
   * Converts PolicyMetadata from API GET response to Policy type
   * Handles snake_case to camelCase conversion
   */
  static fromMetadata(
    metadata: PolicyMetadata,
    parameterMetadata: ParameterMetadataCollection
  ): Policy {
    const parameters = convertPolicyJsonToParameters(metadata.policy_json, parameterMetadata);
    const missingParameters = mergedParameterPaths(
      policyMissingParameters(metadata),
      parameters
        .map(({ name }) => name)
        .filter((name) => parameterMetadata[name]?.type !== 'parameter')
    );
    return {
      id: String(metadata.id),
      countryId: metadata.country_id,
      apiVersion: metadata.api_version,
      parameters,
      ...(missingParameters.length > 0 ? { missingParameters } : {}),
      ...(metadata.label ? { label: metadata.label } : {}),
    };
  }

  /**
   * Converts Policy to format for API POST request
   * Note: API expects snake_case, but we handle that at the API layer
   */
  static toCreationPayload(
    policy: Policy,
    parameterMetadata: ParameterMetadataCollection
  ): PolicyCreationPayload {
    return {
      data: convertParametersToPolicyJson(policy.parameters || [], parameterMetadata),
    };
  }
}
