/** The 404 answer of a server route that is switched off, such as the paused Ask chat's. */
export function flagshipApiDisabledResponse(): Response {
  return new Response(JSON.stringify({ error: 'Not found' }), {
    status: 404,
    headers: { 'Content-Type': 'application/json' },
  });
}

/**
 * Whether a country's Ask chat is switched on. The chat is paused: it is
 * off unless its flag is "on", and its routes return 404 while off, so no
 * model endpoint is reachable. Reads are static so Next.js can inline them.
 */
export function isAskChatEnabled(country: 'us' | 'uk'): boolean {
  if (typeof process === 'undefined') {
    return false;
  }
  return country === 'us'
    ? process.env.NEXT_PUBLIC_US_ASK === 'on'
    : process.env.NEXT_PUBLIC_UK_CHAT === 'on';
}
