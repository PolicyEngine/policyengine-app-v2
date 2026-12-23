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
   *
   * Pass `missingNames`, the parameters known to be gone from the model, to
   * keep their stored values for display. Such a policy cannot be sent back:
   * toCreationPayload refuses a parameter without metadata.
   */
  static fromMetadata(
    metadata: PolicyMetadata,
    parameterMetadata: ParameterMetadataCollection,
    missingNames?: readonly string[]
  ): Policy {
    return {
      id: String(metadata.id),
      countryId: metadata.country_id,
      apiVersion: metadata.api_version,
      parameters: convertPolicyJsonToParameters(
        metadata.policy_json,
        parameterMetadata,
        missingNames
      ),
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
