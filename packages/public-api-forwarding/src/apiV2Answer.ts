// Reading API v2's answers: its success answers put what they return in
// `result.item`, and its refusals are `{status: "error", message}` with an
// HTTP status of 400 or more, and a Retry-After on some. Shared by the
// household calculation helper and the website's routes that call API v2,
// so they read an answer the same way.

export type JsonObject = Record<string, unknown>;

export function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** `result.item` of a success answer, when the answer has one. */
export function resultItem(body: unknown): JsonObject | undefined {
  const result = isJsonObject(body) ? body.result : undefined;
  const item = isJsonObject(result) ? result.item : undefined;
  return isJsonObject(item) ? item : undefined;
}

/** Whether a body is API v2's own error answer: `{status: "error", message}`. */
export function isApiV2ErrorBody(body: unknown): boolean {
  return (
    isJsonObject(body) &&
    body.status === "error" &&
    typeof body.message === "string"
  );
}

export function retryAfterSeconds(response: Response): number | null {
  const value = response.headers.get("retry-after");
  if (value === null) {
    return null;
  }
  // A delay is decimal digits only; a date, or anything else, is ignored.
  const digits = value.trim();
  return /^[0-9]+$/.test(digits) ? Number(digits) : null;
}
