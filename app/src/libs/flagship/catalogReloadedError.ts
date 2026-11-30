/**
 * A load of parameters or variables from the v2 routes finished after the
 * model catalog loaded again (a move to the older report builder and back,
 * a retry, or a country change), so the store dropped what it brought (see
 * holdsCatalogLoad). The load fails rather than reporting them in: asking
 * again loads them under the store's current catalog load.
 */
export class CatalogReloadedError extends Error {
  constructor() {
    super('The model was reloaded before this finished loading. Try again.');
    this.name = 'CatalogReloadedError';
  }
}
