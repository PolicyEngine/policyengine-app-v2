import type { PolicyParameterValue } from '@/types/metadata/policyMetadata';

const VALUE_ESCAPE = '\u0000';
const JSON_VALUE_PREFIX = JSON.stringify(VALUE_ESCAPE).slice(0, -1);

/** Store signed infinities in ordinary JSON that existing browser readers can parse. */
export function stringifyPolicyValues(value: object | null): string {
  const json = JSON.stringify(value, (_key, item: unknown) => {
    if (item === Infinity || item === -Infinity) {
      return `${VALUE_ESCAPE}${item}`;
    }
    return typeof item === 'string' && item.startsWith(VALUE_ESCAPE) ? VALUE_ESCAPE + item : item;
  });
  if (!json.includes(JSON_VALUE_PREFIX)) {
    return json;
  }

  // JSON.parse reads these valid JSON numbers as signed infinities. Match
  // whole string tokens so marker text inside strings and keys stays intact.
  return json.replace(/"(?:[^"\\]|\\.)*"/g, (token: string, offset: number) => {
    if (!token.startsWith(JSON_VALUE_PREFIX) || json[offset + token.length] === ':') {
      return token;
    }
    if (token === `${JSON_VALUE_PREFIX}Infinity"`) {
      return '1e999';
    }
    if (token === `${JSON_VALUE_PREFIX}-Infinity"`) {
      return '-1e999';
    }
    return `"${token.slice(JSON_VALUE_PREFIX.length)}`;
  });
}

/** The API uses text for unbounded values, including inside lists and objects. */
export function policyValueToWire(value: unknown): unknown {
  if (value === Infinity || value === -Infinity) {
    return String(value);
  }
  if (Array.isArray(value)) {
    return value.map(policyValueToWire);
  }
  if (
    value !== null &&
    typeof value === 'object' &&
    Object.getPrototypeOf(value) === Object.prototype
  ) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, policyValueToWire(item)])
    );
  }
  return value;
}
/** Recover limits from older JSON only where the materialized policy confirms them. */
export function restorePolicyInfinities(
  stored: PolicyParameterValue,
  materialized: unknown
): PolicyParameterValue {
  if (stored === null) {
    const value = policyValueToWire(materialized);
    return value === 'Infinity' || value === '-Infinity' ? value : stored;
  }
  if (Array.isArray(stored)) {
    if (!Array.isArray(materialized)) {
      return stored;
    }
    const repaired = stored.map((item, i) => restorePolicyInfinities(item, materialized[i]));
    return repaired.some((item, i) => item !== stored[i]) ? repaired : stored;
  }
  if (typeof stored === 'object' && materialized && typeof materialized === 'object') {
    const source = materialized as Record<string, unknown>;
    const entries = Object.entries(stored).map(
      ([key, item]) => [key, restorePolicyInfinities(item, source[key])] as const
    );
    return entries.some(([key, item]) => item !== stored[key])
      ? Object.fromEntries(entries)
      : stored;
  }
  return stored;
}
