// Reads one answer from the Public API with Node's own HTTP client, which,
// unlike fetch, never decodes a Content-Encoding: the body is the bytes the
// Public API sent. forward() uses it only for a route that passes API v2's
// gzip bytes on unchanged (ForwardOptions.passGzipBody).

import { request as sendHttpRequest, type IncomingMessage } from "node:http";
import { request as sendHttpsRequest } from "node:https";
import { Readable } from "node:stream";

export interface UndecodedReadOptions {
  readonly method: "GET" | "HEAD";
  readonly headers: Headers;
  /** Stops the request, and a body still arriving, when it aborts. */
  readonly signal: AbortSignal;
}

/** Statuses whose answers never have a body. */
const STATUSES_WITHOUT_BODY: ReadonlySet<number> = new Set([204, 205, 304]);

function webHeaders(incoming: IncomingMessage): Headers {
  const headers = new Headers();
  for (const [headerName, value] of Object.entries(incoming.headers)) {
    if (value === undefined) {
      continue;
    }
    for (const item of Array.isArray(value) ? value : [value]) {
      headers.append(headerName, item);
    }
  }
  return headers;
}

/**
 * The answer as a Web Response. Throws a RangeError for a status a Response
 * can't have, such as a missing one.
 */
function webResponse(
  incoming: IncomingMessage,
  method: UndecodedReadOptions["method"],
): Response {
  const statusCode = incoming.statusCode ?? 0;
  const headers = webHeaders(incoming);
  if (method === "HEAD" || STATUSES_WITHOUT_BODY.has(statusCode)) {
    incoming.resume();
    return new Response(null, { status: statusCode, headers });
  }
  const body = Readable.toWeb(
    incoming,
  ) as unknown as ReadableStream<Uint8Array>;
  return new Response(body, { status: statusCode, headers });
}

/**
 * Sends a GET or HEAD request without a body to an http or https URL and
 * resolves with the answer, once its headers arrive: its status, its
 * headers and its body as it arrives, never decoded. Never follows a
 * redirect. Rejects when the request fails or the signal aborts before the
 * headers arrive; an abort after that ends the body with an error.
 */
export function readUndecoded(
  url: URL,
  options: UndecodedReadOptions,
): Promise<Response> {
  const sendRequest =
    url.protocol === "https:" ? sendHttpsRequest : sendHttpRequest;
  return new Promise<Response>((resolve, reject) => {
    const outgoing = sendRequest(
      url,
      {
        method: options.method,
        headers: Object.fromEntries(options.headers),
        signal: options.signal,
      },
      (incoming) => {
        try {
          resolve(webResponse(incoming, options.method));
        } catch (error) {
          incoming.destroy();
          reject(error);
        }
      },
    );
    outgoing.on("error", reject);
    outgoing.end();
  });
}
