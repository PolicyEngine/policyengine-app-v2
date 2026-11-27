/** What the Local areas tab says when the national run is on an older version of the model. */
export const OLDER_VERSIONS_TEXT =
  /local-area impacts are calculated only on the current version of the model/i;

/** The button that re-runs the national report and then its local-area report. */
export const RERUN_WITH_LOCAL_AREAS_LABEL = 'Re-run the report and its local areas';

/** What the tab says when the release refuses `data_source` and the national result holds no areas. */
export const NO_LOCAL_AREA_DATASET_TEXT =
  /this version of the model calculates local areas within national results/i;

/** The map title once a level's areas are drawn. */
export const CONSTITUENCY_MAP_TITLE = 'Absolute household income change by constituency';

/** The note under the constituency map for the two withheld constituencies the fixture lists. */
export const TWO_WITHHELD_CONSTITUENCIES_NOTE = /^2 of 650 constituencies are not reported\./;

/** The overview card's copy on the detailed-save routes, for results without local areas. */
export const ON_OPEN_CARD_COPY =
  'Compare income changes across constituencies and local authorities on a map. They calculate when you open the tab, in a few minutes.';
