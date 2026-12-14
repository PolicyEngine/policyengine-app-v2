import {
  mergedParameterPaths,
  pathsMissingFromModel,
  policyMissingParameters,
} from '@/libs/flagship/missingParameters';
import { Policy } from '@/types/ingredients/Policy';
import type { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';
import {
  PolicyMetadata,
  type SerializedPolicyMetadataParams,
} from '@/types/metadata/policyMetadata';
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
    // The API checks the entire model. Local metadata covers only gov paths.
    const missingParameters = mergedParameterPaths(
      policyMissingParameters(metadata, () =>
        pathsMissingFromModel(Object.keys(metadata.policy_json), parameterMetadata)
      )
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

  /** Variations reuse a parsed policy, including values outside the local parameter catalog. */
  static toVariationData(policy: Policy): SerializedPolicyMetadataParams {
    return Object.fromEntries(
      (policy.parameters ?? []).map(({ name, values }) => [
        name,
        Object.fromEntries(
          values.map(({ startDate, endDate, value }) => [`${startDate}.${endDate}`, value])
        ),
      ])
    );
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
