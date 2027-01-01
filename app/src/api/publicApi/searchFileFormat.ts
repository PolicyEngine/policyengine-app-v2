/**
 * The search file format this app reads; a later format needs code that
 * reads it. Format 1, which also listed model assumptions, is no longer
 * served. In a module of its own, so the search worker, which checks the
 * format, doesn't bundle the API client.
 */
export const SUPPORTED_SEARCH_FILE_FORMAT = 2;
