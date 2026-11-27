import { ukNationalReport } from '@/tests/fixtures/api/publicApi/v2LocalAreaReportMocks';
import { V2_SECOND_YEAR_REPORT_ID } from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { UNVERSIONED_OUTPUT_WITHOUT_AREAS } from '@/tests/fixtures/components/flagship/report/ukLocalAreaSectionMocks';

/** A detailed-save national result without local areas: API v1's results name no .py version. */
export const V2_NATIONAL_OUTPUT_WITHOUT_AREAS = UNVERSIONED_OUTPUT_WITHOUT_AREAS;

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

/** The overview card's copy for results without local areas that promises nothing. */
export const PLAIN_CARD_COPY =
  'Compare income changes across constituencies and local authorities on a map.';

/** The UK-wide report's next year, as a budget window's year switcher shows it. */
export const NEXT_YEAR_KEY = 'b'.repeat(64);
export const nextYearReport = () =>
  ukNationalReport({
    id: V2_SECOND_YEAR_REPORT_ID,
    year: 2027,
    dataset_independent_key: NEXT_YEAR_KEY,
  });
