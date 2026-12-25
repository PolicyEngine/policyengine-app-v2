/* eslint-disable no-console */
/**
 * Take a picture of every kind of value Build can set, in the app's table and
 * in each tab of its details, at three widths; of every state a row can be in;
 * and of the same values in a report's Modify reform panel.
 *
 * One component draws them all (ParameterValueRows), so a change to it shows
 * in many places: this takes every picture again with one command. It opens a
 * running copy of the app in Google Chrome, with a new, empty profile, and
 * adds each parameter in Build's search as a person does.
 *
 * Run from app/ with the app running (bun run calculator:dev):
 *   bun scripts/capture-parameter-inputs.ts --out ~/pictures
 *   bun scripts/capture-parameter-inputs.ts --out ~/pictures --url http://localhost:3030
 *   bun scripts/capture-parameter-inputs.ts --out ~/pictures --country uk --kind money,list
 *   bun scripts/capture-parameter-inputs.ts --out ~/pictures \
 *     --report us-every-kind=http://localhost:3030/us/report/123
 *
 * Each picture is named {country}-{kind}-{table or tab}-{width}.png, and each
 * report's {name}-{width}.png. --kind also takes "states", a table with a row
 * in each state, and "loading", its placeholders. With --report and no --kind,
 * it takes the reports' pictures alone.
 */

import { mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, type Browser, type BrowserContext, type Locator, type Page } from 'playwright';

type Country = 'us' | 'uk';
type Tab = 'New value' | 'By year' | 'Custom dates' | 'Indexed';

/** A kind of value, with a parameter of that kind in each country that has one. */
interface ParameterKind {
  name: string;
  /** What Build's list holds it as: a policy parameter, unless a model assumption. */
  assumption?: boolean;
  /** Search leaves it out: only a saved reform or a link brings it to Build. */
  notInSearch?: boolean;
  parameters: Partial<Record<Country, { path: string; tabs: Tab[] }>>;
}

const THREE_TABS: Tab[] = ['New value', 'By year', 'Custom dates'];
const ALL_TABS: Tab[] = [...THREE_TABS, 'Indexed'];
const LIST_TABS: Tab[] = ['New value', 'Custom dates'];

const KINDS: ParameterKind[] = [
  {
    name: 'money',
    parameters: {
      us: { path: 'gov.irs.credits.ctc.refundable.individual_max', tabs: ALL_TABS },
      uk: { path: 'gov.hmrc.income_tax.allowances.personal_allowance.amount', tabs: ALL_TABS },
    },
  },
  {
    name: 'percentage',
    parameters: {
      us: { path: 'gov.irs.credits.ctc.refundable.phase_in.rate', tabs: THREE_TABS },
      uk: { path: 'gov.dwp.universal_credit.means_test.reduction_rate', tabs: THREE_TABS },
    },
  },
  {
    name: 'number',
    parameters: {
      us: { path: 'gov.aca.family_tier_dependent_child_age_threshold', tabs: THREE_TABS },
      uk: {
        path: 'gov.dfe.extended_childcare_entitlement.minimum_weekly_hours',
        tabs: THREE_TABS,
      },
    },
  },
  {
    name: 'yes-no',
    parameters: {
      us: { path: 'gov.irs.credits.ctc.adult_ssn_requirement_applies', tabs: THREE_TABS },
      uk: { path: 'gov.dwp.state_pension.triple_lock.active', tabs: THREE_TABS },
    },
  },
  {
    name: 'no-limit',
    parameters: {
      us: {
        path: 'gov.irs.credits.energy_efficient_home_improvement.cap.lifetime.total',
        tabs: ALL_TABS,
      },
      uk: { path: 'gov.dwp.universal_credit.elements.child.limit.child_count', tabs: THREE_TABS },
    },
  },
  {
    name: 'date',
    parameters: {
      uk: { path: 'gov.dwp.housing_benefit.allowances.pension_age_cutoff', tabs: THREE_TABS },
    },
  },
  {
    name: 'list',
    parameters: {
      us: { path: 'gov.usda.snap.categorical_eligibility', tabs: LIST_TABS },
      uk: {
        path: 'gov.dfe.extended_childcare_entitlement.disability_criteria',
        tabs: LIST_TABS,
      },
    },
  },
  {
    name: 'formula',
    notInSearch: true,
    parameters: {
      uk: { path: 'gov.dwp.state_pension.triple_lock.outturn', tabs: THREE_TABS },
    },
  },
  {
    name: 'group',
    parameters: {
      us: { path: 'gov.irs.deductions.standard.amount', tabs: ALL_TABS },
      uk: { path: 'gov.dwp.universal_credit.standard_allowance.amount', tabs: ALL_TABS },
    },
  },
  {
    name: 'large-group',
    parameters: {
      us: { path: 'gov.aca.family_tier_states', tabs: THREE_TABS },
      uk: { path: 'gov.local_authorities.council_tax.band_d.amounts', tabs: ALL_TABS },
    },
  },
  {
    name: 'group-of-lists',
    parameters: {
      us: { path: 'gov.states.al.dhr.ccsp.region.counties', tabs: LIST_TABS },
    },
  },
  {
    name: 'schedule-of-amounts',
    parameters: {
      us: { path: 'gov.irs.credits.ctc.amount.base', tabs: ALL_TABS },
      uk: { path: 'gov.dfe.childcare_funding_rate', tabs: ALL_TABS },
    },
  },
  {
    name: 'schedule-of-rates',
    parameters: {
      us: { path: 'gov.irs.credits.eitc.phase_in_rate', tabs: THREE_TABS },
      uk: { path: 'gov.hmrc.income_tax.rates.uk', tabs: ALL_TABS },
    },
  },
  {
    name: 'schedule-of-yes-no',
    parameters: {
      us: { path: 'gov.aca.ptc_income_eligibility', tabs: THREE_TABS },
      uk: { path: 'gov.dfe.compulsory_school_age', tabs: THREE_TABS },
    },
  },
  {
    name: 'schedule-by-date',
    parameters: {
      uk: { path: 'gov.dwp.state_pension.age.age_by_birth_date', tabs: THREE_TABS },
    },
  },
  {
    name: 'assumption-percentage',
    assumption: true,
    parameters: {
      us: {
        path: 'gov.simulation.labor_supply_responses.elasticities.income',
        tabs: THREE_TABS,
      },
      uk: {
        path: 'gov.simulation.labour_supply_responses.income_elasticity',
        tabs: THREE_TABS,
      },
    },
  },
  {
    name: 'assumption-number',
    assumption: true,
    parameters: {
      us: {
        path: 'gov.simulation.labor_supply_responses.elasticities.substitution.age_threshold',
        tabs: THREE_TABS,
      },
    },
  },
  {
    name: 'assumption-yes-no',
    assumption: true,
    parameters: {
      uk: {
        path: 'gov.simulation.capital_gains_responses.separate_badr_elasticity',
        tabs: THREE_TABS,
      },
    },
  },
  {
    name: 'assumption-money',
    assumption: true,
    parameters: {
      uk: { path: 'gov.simulation.private_school_vat.private_school_fees', tabs: ALL_TABS },
    },
  },
  {
    name: 'assumption-group',
    assumption: true,
    parameters: {
      us: {
        path: 'gov.simulation.labor_supply_responses.elasticities.substitution.by_position_and_decile.primary',
        tabs: THREE_TABS,
      },
      uk: {
        path: 'gov.simulation.uc_deductions.mean_monthly_amount_by_type',
        tabs: ALL_TABS,
      },
    },
  },
  {
    name: 'assumption-large-group',
    assumption: true,
    parameters: {
      uk: {
        path: 'gov.simulation.private_school_vat.private_school_attendance_rate',
        tabs: THREE_TABS,
      },
    },
  },
];

const FOREVER = '2100-12-31';
const fromYear = (year: number, value: unknown) => [
  { startDate: `${year}-01-01`, endDate: FOREVER, value },
];

/**
 * A reform with a row in each state one can be in, as the browser stores a
 * draft (libs/draftReform.ts): some of these states only an older saved reform
 * or several clicks bring about.
 */
const STATES_DRAFT = {
  countryId: 'us',
  label: 'A row in each state',
  population: { scope: 'national' },
  source: 'manual',
  provisions: [
    // Not changed.
    {
      path: 'gov.irs.credits.ctc.refundable.phase_in.rate',
      breadcrumb: 'IRS → Credits → CTC refundable phase-in rate',
      unit: '/1',
      baselineValue: 0.15,
      value: 0.15,
    },
    // Changed from the report's year on.
    {
      path: 'gov.irs.credits.ctc.refundable.individual_max',
      breadcrumb: 'IRS → Credits → Child tax credit refundable maximum amount',
      unit: 'currency-USD',
      baselineValue: 1700,
      value: 2200,
      intervals: fromYear(2026, 2200),
    },
    // Indexed.
    {
      path: 'gov.irs.credits.ctc.refundable.phase_in.threshold',
      breadcrumb: 'IRS → Credits → CTC refundable phase-in threshold',
      unit: 'currency-USD',
      baselineValue: 2500,
      value: 3000,
      intervals: fromYear(2026, 3000),
      growth: 'gov.bls.cpi.cpi_u',
    },
    // Changed for one year.
    {
      path: 'gov.irs.payroll.social_security.cap',
      breadcrumb: 'IRS → Payroll → Social Security earnings cap',
      unit: 'currency-USD',
      baselineValue: 184500,
      value: 250000,
      intervals: [{ startDate: '2026-01-01', endDate: '2026-12-31', value: 250000 }],
    },
    // Changed over several periods.
    {
      path: 'gov.irs.payroll.medicare.additional.rate',
      breadcrumb: 'IRS → Payroll → Additional Medicare Tax rate',
      unit: '/1',
      baselineValue: 0.009,
      value: 0.01,
      intervals: [
        { startDate: '2026-01-01', endDate: '2026-12-31', value: 0.01 },
        { startDate: '2027-01-01', endDate: '2027-12-31', value: 0.015 },
        { startDate: '2028-01-01', endDate: FOREVER, value: 0.02 },
      ],
    },
    // Changed from another year than the report's.
    {
      path: 'gov.aca.family_tier_dependent_child_age_threshold',
      breadcrumb: 'ACA → Family tier dependent child age threshold',
      unit: 'year',
      baselineValue: 26,
      value: 26,
      intervals: fromYear(2028, 27),
    },
    // A list with an option removed.
    {
      path: 'gov.usda.snap.categorical_eligibility',
      breadcrumb: 'USDA → SNAP → Categorical eligibility',
      unit: 'list',
      baselineValue: ['ssi', 'is_tanf_non_cash_eligible', 'tanf'],
      value: ['ssi', 'tanf'],
      intervals: fromYear(2026, ['ssi', 'tanf']),
    },
    // A schedule whose fields change on different dates.
    {
      path: 'gov.irs.credits.eitc.max[0].amount',
      breadcrumb: 'IRS → Credits → EITC → Maximum → Bracket 1 → Amount',
      unit: 'currency-USD',
      baselineValue: 664,
      value: 900,
      intervals: fromYear(2026, 900),
    },
    {
      path: 'gov.irs.credits.eitc.max[1].amount',
      breadcrumb: 'IRS → Credits → EITC → Maximum → Bracket 2 → Amount',
      unit: 'currency-USD',
      baselineValue: 4427,
      value: 4427,
      intervals: fromYear(2027, 5000),
    },
    // One of many values changed.
    {
      path: 'gov.aca.family_tier_states.AL',
      breadcrumb: 'ACA → Family tier rating states → AL',
      unit: 'bool',
      baselineValue: false,
      value: true,
      intervals: fromYear(2026, true),
    },
    // A value the app can't change, from an older saved reform.
    {
      path: 'gov.aca.required_contribution_percentage.initial',
      breadcrumb: 'ACA → Required contribution percentage → Initial',
      unit: '/1',
      baselineValue: [0.021, 0.0314, 0.0419, 0.066, 0.0844, 0.0996],
      value: [0, 0, 0, 0.02, 0.04, 0.06],
      intervals: fromYear(2026, [0, 0, 0, 0.02, 0.04, 0.06]),
    },
  ],
};
/** A reform that holds one value set by a formula: current law has no number. */
const formulaDraft = (countryId: Country, parameterPath: string) => ({
  countryId,
  label: 'A value set by a formula',
  population: { scope: 'national' },
  source: 'manual',
  provisions: [
    {
      path: parameterPath,
      breadcrumb: 'DWP → State Pension → Triple lock → Outturn',
      unit: '/1',
      baselineValue: null,
      value: null,
    },
  ],
});

/** Has the pages of a context open with a reform the browser already holds. */
const holdDraft = (context: BrowserContext, draft: object) =>
  context.addInitScript(
    (stored) => localStorage.setItem('pe-draft-reform', JSON.stringify(stored)),
    draft
  );

/** What --kind takes besides the kinds. */
const TABLE_STATES = ['states', 'loading'] as const;

/** A computer, a tablet and a phone, as the visual reviews use. */
const WIDTHS = [1440, 768, 390];
/** The window's height to start with; it grows to show what a picture is of. */
const HEIGHT = 1000;
/** Room for the page's own title and run bar, so neither stands over the table. */
const ROOM_AROUND_TABLE = 900;
/** Under the last thing in a part that fills the window. */
const ROOM_UNDER_LAST = 16;
/** The model's parameters can take this long to load in a new profile. */
const LOAD_TIMEOUT_MS = 90_000;
/** How long a report's panel stays open with its values before its picture. */
const STEADY_SECONDS = 4;
/** How many Chrome windows work at once: more would slow each of them. */
const WINDOWS = 3;

/** The buttons a development copy adds over the page: Next.js's and the query cache's. */
const DEVELOPMENT_TOOLS_HIDDEN =
  'nextjs-portal, .tsqd-parent-container { display: none !important; }';

const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-');

/** Waits until what is on screen has loaded and no longer moves. */
async function settle(page: Page) {
  await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), undefined, {
    timeout: LOAD_TIMEOUT_MS,
  });
  await page.waitForTimeout(350);
}

/** How far a part's content runs past what it shows, in it or in what it holds. */
const hiddenHeight = (part: Locator) =>
  part.evaluate((element) =>
    Math.max(
      ...[element, ...element.querySelectorAll('*')].map(
        (inner) => inner.scrollHeight - inner.clientHeight
      )
    )
  );

/**
 * Pictures of one part of the page, one at each width, whole, however tall it
 * is. The page stays open from one width to the next, as a window resized by
 * hand does, so each kind loads the model's parameters once. A part that fills
 * the window, however little it holds, ends its picture under `last`.
 */
async function photograph(
  part: Locator,
  fileAt: (width: number) => string,
  widths: number[],
  last?: Locator
) {
  const page = part.page();
  // No box focused, so no picture shows a focus ring or a cursor.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.mouse.move(0, 0);
  for (const width of widths) {
    await page.setViewportSize({ width, height: HEIGHT });
    await page.waitForTimeout(350);
    const height =
      (await part.evaluate((element) => element.scrollHeight)) + (await hiddenHeight(part));
    await page.setViewportSize({
      width,
      height: Math.min(Math.max(HEIGHT, height + ROOM_AROUND_TABLE), 12_000),
    });
    await page.waitForTimeout(350);
    const picture = {
      path: fileAt(width),
      animations: 'disabled',
      style: DEVELOPMENT_TOOLS_HIDDEN,
      timeout: LOAD_TIMEOUT_MS,
    } as const;
    const partBox = last && (await part.boundingBox());
    const lastBox = await last?.boundingBox();
    if (partBox && lastBox) {
      const bottom = lastBox.y + lastBox.height + ROOM_UNDER_LAST;
      await page.screenshot({ ...picture, clip: { ...partBox, height: bottom - partBox.y } });
    } else {
      await part.screenshot(picture);
    }
  }
}

interface ModelResponse {
  contentType: string;
  body: Buffer;
}

/** The model's names and values, by address: large, and the same for every page. */
const modelResponses = new Map<string, Promise<ModelResponse>>();

/** Asked for by the script, not a page: a page that closes would leave its request unanswered. */
async function fetchModelResponse(address: string): Promise<ModelResponse> {
  const response = await fetch(address, { signal: AbortSignal.timeout(LOAD_TIMEOUT_MS) });
  if (!response.ok) {
    throw new Error(`${address} answered ${response.status}`);
  }
  return {
    contentType: response.headers.get('content-type') ?? 'application/json',
    body: Buffer.from(await response.arrayBuffer()),
  };
}

/**
 * Answers a page's requests for the model's files from this script's memory.
 * Over HTTP, not Playwright's route.fulfill: a file is over 20 MB, and Bun
 * writes one that large to Chrome's pipe so slowly that pages time out.
 */
const modelServer = createServer(async (request, response) => {
  const wanted = new URL(request.url ?? '/', 'http://localhost').searchParams.get('address') ?? '';
  const fetched = modelResponses.get(wanted) ?? fetchModelResponse(wanted);
  modelResponses.set(wanted, fetched);
  try {
    const { contentType, body } = await fetched;
    response.writeHead(200, { 'content-type': contentType, 'content-length': body.length });
    response.end(body);
  } catch {
    // Not kept: the page, or the next one, asks again.
    modelResponses.delete(wanted);
    response.writeHead(502).end();
  }
});

/** A new profile, whose requests for the model's files go to the script's own server. */
async function newProfile(browser: Browser, width: number) {
  const context = await browser.newContext({ viewport: { width, height: HEIGHT } });
  await context.route(/\/v2\/(model-catalog|parameters\/search-file)/, async (route) => {
    const request = route.request();
    if (request.method() !== 'GET') {
      return route.fallback();
    }
    const { port } = modelServer.address() as AddressInfo;
    const address = encodeURIComponent(request.url());
    await route.continue({ url: `http://127.0.0.1:${port}/?address=${address}` });
  });
  return context;
}

/** Opens a new reform in a new profile, holding the one parameter. */
async function openWithParameter(
  browser: Browser,
  address: string,
  country: Country,
  kind: ParameterKind,
  parameterPath: string,
  width: number
) {
  const context = await newProfile(browser, width);
  if (kind.notInSearch) {
    await holdDraft(context, formulaDraft(country, parameterPath));
  }
  const page = await context.newPage();
  await page.goto(`${address}/${country}/build`, {
    waitUntil: 'domcontentloaded',
    timeout: LOAD_TIMEOUT_MS,
  });
  /** Adds a parameter by its path, which its search result shows. */
  const add = async (search: string, wanted: string) => {
    await page.getByRole('combobox', { name: search }).fill(wanted, { timeout: LOAD_TIMEOUT_MS });
    await page
      .getByRole('option')
      .filter({ hasText: wanted })
      .first()
      .click({ timeout: LOAD_TIMEOUT_MS });
  };
  if (kind.assumption) {
    // Build offers model assumptions once the reform holds a parameter.
    await add('Search parameters', KINDS[0].parameters[country]!.path);
    await page.getByRole('button', { name: 'Add model assumptions' }).click();
    await add('Search model assumptions', parameterPath);
  } else if (!kind.notInSearch) {
    await add('Search parameters', parameterPath);
  }
  const table = page.getByRole('table', {
    name: kind.assumption ? 'Assumptions' : 'Parameters',
    exact: true,
  });
  await table.waitFor({ timeout: LOAD_TIMEOUT_MS });
  await settle(page);
  return { context, page, table };
}

/** One kind in one country: the table, then each tab of its details, at every width. */
async function captureKind(
  browser: Browser,
  address: string,
  folder: string,
  country: Country,
  kind: ParameterKind,
  widths: number[]
) {
  const parameter = kind.parameters[country];
  if (!parameter) {
    return;
  }
  const { context, page, table } = await openWithParameter(
    browser,
    address,
    country,
    kind,
    parameter.path,
    widths[0]
  );
  try {
    const name = (part: string) => (width: number) =>
      path.join(folder, `${country}-${kind.name}-${slug(part)}-${width}.png`);
    const tabs = table.getByRole('tab');
    if (!kind.notInSearch) {
      // Adding a parameter opens it.
      await tabs.first().waitFor();
      await table.getByRole('button', { name: /^Close / }).click();
      await settle(page);
    }
    await photograph(table, name('table'), widths);
    await table.getByRole('button', { name: /^Open / }).click();
    await tabs.first().waitFor();
    const offered = (await tabs.allTextContents()).map((text) => text.trim());
    if (offered.join() !== parameter.tabs.join()) {
      console.error(`${country} ${kind.name}: tabs ${offered.join(', ')}, not ${parameter.tabs}`);
    }
    for (const tab of offered) {
      await table.getByRole('tab', { name: tab, exact: true }).click();
      await settle(page);
      await photograph(table, name(tab), widths);
    }
  } finally {
    await context.close();
  }
}

/** Build's table with a row in each state, or, held back, its placeholders. */
async function captureStates(
  browser: Browser,
  address: string,
  folder: string,
  state: (typeof TABLE_STATES)[number],
  widths: number[]
) {
  const context = await newProfile(browser, widths[0]);
  try {
    await holdDraft(context, STATES_DRAFT);
    if (state === 'loading') {
      // The parameters' names and values never arrive.
      await context.route(
        /\/(metadata|model-catalog\/parameters|parameters\/search-file)/,
        () => {}
      );
    }
    const page = await context.newPage();
    await page.goto(`${address}/us/build`, {
      waitUntil: 'domcontentloaded',
      timeout: LOAD_TIMEOUT_MS,
    });
    const table =
      state === 'loading'
        ? page.locator('[aria-busy="true"]').first()
        : page.getByRole('table', { name: 'Parameters', exact: true });
    await table.waitFor({ timeout: LOAD_TIMEOUT_MS });
    if (state === 'states') {
      await settle(page);
    }
    await photograph(table, (width) => path.join(folder, `us-${state}-table-${width}.png`), widths);
  } finally {
    await context.close();
  }
}

/** A report's Modify reform panel, open. */
async function captureReport(
  browser: Browser,
  folder: string,
  name: string,
  reportAddress: string,
  widths: number[]
) {
  const context = await newProfile(browser, widths[0]);
  try {
    const page = await context.newPage();
    await page.goto(reportAddress, { waitUntil: 'domcontentloaded', timeout: LOAD_TIMEOUT_MS });
    const openButton = page.getByRole('button', { name: /open modify reform/i });
    await openButton.waitFor({ timeout: LOAD_TIMEOUT_MS });
    const panel = page.getByLabel('Modify reform', { exact: true });
    const values = panel.getByRole('table').first();
    // The panel starts over, folded, when the reform arrives and when the
    // model's assumptions do: it is opened again until it stays open.
    const latestOpen = Date.now() + LOAD_TIMEOUT_MS;
    for (let secondsOpen = 0; secondsOpen < STEADY_SECONDS; ) {
      if (Date.now() > latestOpen) {
        throw new Error('The panel did not stay open with its values');
      }
      if (await openButton.isVisible()) {
        await openButton.click();
      }
      await page.waitForTimeout(1000);
      secondsOpen = (await values.isVisible()) ? secondsOpen + 1 : 0;
    }
    await settle(page);
    // The report beside the panel: its charts, drawn again at each size, would
    // take most of the time.
    await panel.evaluate((element) => {
      let part: Element = element;
      while (part.parentElement && part.parentElement !== document.body) {
        for (const beside of part.parentElement.children) {
          if (beside !== part) {
            (beside as HTMLElement).style.display = 'none';
          }
        }
        part = part.parentElement;
      }
    });
    await photograph(
      panel,
      (width) => path.join(folder, `${name}-${width}.png`),
      widths,
      panel.getByRole('button', { name: 'Edit in Build' })
    );
  } finally {
    await context.close();
  }
}

const { values: options } = parseArgs({
  args: process.argv.slice(2),
  options: {
    out: { type: 'string' },
    url: { type: 'string', default: 'http://localhost:3001' },
    country: { type: 'string' },
    kind: { type: 'string' },
    width: { type: 'string' },
    report: { type: 'string', multiple: true, default: [] },
  },
});
if (!options.out) {
  throw new Error('Name the folder for the pictures: --out <folder>');
}
const outFolder = path.resolve(options.out);
mkdirSync(outFolder, { recursive: true });
const address = options.url.replace(/\/$/, '');
const kindNames = options.kind?.split(',');
const allNames = [...KINDS.map((kind) => kind.name), ...TABLE_STATES];
const unknownKinds = kindNames?.filter((name) => !allNames.includes(name)) ?? [];
if (unknownKinds.length > 0) {
  throw new Error(`No kind is called ${unknownKinds.join(', ')}`);
}
const kinds = kindNames
  ? KINDS.filter((kind) => kindNames.includes(kind.name))
  : options.report.length > 0
    ? []
    : KINDS;
const states = TABLE_STATES.filter((state) =>
  kindNames ? kindNames.includes(state) : kinds.length > 0 && options.country !== 'uk'
);
const countries = (['us', 'uk'] as const).filter(
  (country) => !options.country || options.country === country
);
const widths = options.width?.split(',').map(Number) ?? WIDTHS;

await new Promise<void>((resolve) => modelServer.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch({ channel: 'chrome' });
const jobs = [
  ...kinds.flatMap((kind) =>
    countries
      .filter((country) => kind.parameters[country])
      .map((country) => ({
        label: `${country} ${kind.name}`,
        run: () => captureKind(browser, address, outFolder, country, kind, widths),
      }))
  ),
  ...states.map((state) => ({
    label: `us ${state}`,
    run: () => captureStates(browser, address, outFolder, state, widths),
  })),
  ...options.report.map((report) => {
    const [name, ...addressParts] = report.split('=');
    return {
      label: name,
      run: () => captureReport(browser, outFolder, name, addressParts.join('='), widths),
    };
  }),
];
let failures = 0;
const waiting = [...jobs];
await Promise.all(
  Array.from({ length: Math.min(WINDOWS, jobs.length) }, async () => {
    for (let job = waiting.shift(); job; job = waiting.shift()) {
      try {
        await job.run();
        console.log(`taken: ${job.label}`);
      } catch (error) {
        failures += 1;
        console.error(`failed: ${job.label}: ${(error as Error).message.split('\n')[0]}`);
      }
    }
  })
);
await browser.close();
modelServer.close();
console.log(`${jobs.length - failures} of ${jobs.length} taken, in ${outFolder}`);
process.exitCode = failures > 0 ? 1 : 0;
