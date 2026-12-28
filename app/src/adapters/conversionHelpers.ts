import { readStoredInterval, storedValueOf } from '@/libs/flagship/storedPolicyValues';
import { ReportOutput } from '@/types/ingredients/Report';
import type { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';
import {
  PolicyMetadataParams,
  PolicyMetadataParamValues,
  SerializedPolicyMetadataParams,
} from '@/types/metadata/policyMetadata';
import { Parameter } from '@/types/subIngredients/parameter';
import { ValueInterval } from '@/types/subIngredients/valueInterval';
import { coercePolicyParameterValue, resolvePolicyParameterValueSpec } from '@/utils/valueCoercion';

/**
 * Converts PolicyMetadataParamValues (with "startDate.endDate" keys) into ValueInterval array.
 * Throws on a date key or an indexed value in a form the app cannot read.
 * Copied from src/libs/policyParameterTransform.ts
 *
 * Null `parameterMetadata` is for a parameter the model no longer has:
 * nothing types its values, so they stay as stored.
 */
export function convertDateRangeMapToValueIntervals(
  parameterName: string,
  paramValues: PolicyMetadataParamValues,
  parameterMetadata: ParameterMetadataCollection | null
): ValueInterval[] {
  const valueSpec =
    parameterMetadata && resolvePolicyParameterValueSpec(parameterName, parameterMetadata);
  return Object.entries(paramValues).map(([dateKey, stored]) =>
    readStoredInterval(
      dateKey,
      stored,
      valueSpec ? (value) => coercePolicyParameterValue(value, valueSpec, parameterName) : undefined
    )
  );
}

/**
 * Converts PolicyMetadata.policy_json into Parameter[] format
 * Copied from src/libs/policyParameterTransform.ts
 *
 * A parameter in `missingNames`, which the model no longer has, keeps its
 * stored values. Any other name without metadata is an error.
 */
export function convertPolicyJsonToParameters(
  policyJson: PolicyMetadataParams,
  parameterMetadata: ParameterMetadataCollection,
  missingNames: readonly string[] = []
): Parameter[] {
  return Object.entries(policyJson).map(([paramName, dateValueMap]) => {
    const valueIntervals = convertDateRangeMapToValueIntervals(
      paramName,
      dateValueMap,
      missingNames.includes(paramName) ? null : parameterMetadata
    );

    return {
      name: paramName,
      values: valueIntervals,
    };
  });
}

/**
 * Converts Parameter[] to PolicyMetadataParams format for API payloads
 */
export function convertParametersToPolicyJson(
  parameters: Parameter[],
  parameterMetadata: ParameterMetadataCollection
): SerializedPolicyMetadataParams {
  const data: SerializedPolicyMetadataParams = {};

  parameters.forEach((param) => {
    const valueSpec = resolvePolicyParameterValueSpec(param.name, parameterMetadata);
    data[param.name] = param.values.reduce(
      (acc, cur) => ({
        ...acc,
        [`${cur.startDate}.${cur.endDate}`]: storedValueOf({
          value: coercePolicyParameterValue(cur.value, valueSpec, param.name),
          indexing: cur.indexing,
        }),
      }),
      {}
    );
  });

  return data;
}

/**
 * Serializer for ReportOutput to JSON string
 * TODO: Placeholder for custom serialization logic when report structure is finalized
 */
function reportOutputSerializer(_key: string, value: any): any {
  // Placeholder: currently performs default serialization
  return value;
}

/**
 * Deserializer for JSON string to ReportOutput
 * TODO: Placeholder for custom deserialization logic when report structure is finalized
 */
function reportOutputDeserializer(_key: string, value: any): any {
  // Placeholder: currently performs default deserialization
  return value;
}

/**
 * Converts ReportOutput to JSON string format for ReportMetadata
 */
export function convertReportOutputToJson(output: ReportOutput | null): string | null {
  if (output === null) {
    return null;
  }
  return JSON.stringify(output, reportOutputSerializer);
}

/**
 * Converts JSON string from ReportMetadata to ReportOutput format
 */
export function convertJsonToReportOutput(jsonString: string | null): ReportOutput | null {
  if (jsonString === null) {
    return null;
  }
  return JSON.parse(jsonString, reportOutputDeserializer);
}
