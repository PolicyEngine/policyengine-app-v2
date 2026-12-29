import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { STATE_NAMES } from '@/api/billFeed';
import { VariableNamesFailed } from '@/components/flagship/V3VariablesGate';
import { Text } from '@/components/ui';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { colors, spacing, typography } from '@/designTokens';
import { useV3Variables } from '@/hooks/useV3Variables';
import {
  CalibrationCountry,
  calibrationFitForGeography,
  CalibrationMatches,
  calibrationMatchesForPaths,
  calibrationPreviewTargets,
  CalibrationRing,
  calibrationTargetLabel,
  CalibrationTargetRow,
  calibrationVariableLabel,
  CLOSE_FIT_ERROR,
  dashboardRelease,
  dashboardTargetsUrl,
  formatCalibrationValue,
  GeographyCalibrationFit,
  geographyForRegion,
  isNationalGeography,
  ukCalibrationMatchesForPaths,
} from '@/libs/flagship/calibrationMatching';
import type { ReportValidationSnapshot } from '@/libs/flagship/reportValidation';
import { ukCalibrationProgramLabel } from '@/libs/flagship/ukCalibrationPrograms';
import type { RootState } from '@/store';
import {
  CellNote,
  detailStyle,
  EvidenceTable,
  labelCellStyle,
  linkStyle,
  numberCellStyle,
  percentText,
  rowButtonStyle,
  rowStyle,
  summaryStyle,
  ValidationCard,
  ValidationLoading,
  ValidationNote,
  ValidationSubheading,
} from './ValidationDisplay';

/**
 * The data-side validation surface for a report: which of the variables
 * this reform moves are calibration targets of the microdata, and how
 * well the current Microcosm release fits them — the model's baseline
 * totals against the official ones. Nearest variables first; the
 * interacted quantity within the mechanism is the one that bounds the
 * data-side bias of the estimate.
 */

export const RING_LABELS: Record<CalibrationRing, string> = {
  primary: 'Primary',
  mechanism: 'Mechanism',
  downstream: 'Downstream',
};

/** The dependency depth in words: 1 is a formula that reads the parameter itself. */
export function describeDepth(depth: number): string {
  if (depth <= 1) {
    return 'reads the parameter directly';
  }
  return `${depth} formula steps from the parameter`;
}

/** Above this the fit is worth calling out; the diagnostics skill's escalation bar. */
export const ATTENTION_ERROR = 0.25;

const CALIBRATION_COLUMNS = ['Target', 'Period', 'Official', 'PolicyEngine', 'Gap'];

function gapOf(target: CalibrationTargetRow): string {
  return target.relativeError === null ? '—' : percentText(target.relativeError);
}

/**
 * Calibration diagnostics cover the US and the UK: the dashboard serves
 * both countries' targets. The US joins them through the traced
 * dependency map, the UK through its programme table.
 */
export function hasCalibrationDiagnostics(countryId: string | null | undefined): boolean {
  return countryId === 'us' || countryId === 'uk';
}

/**
 * Resolves the matches as soon as the paths and region are known — call
 * at page level so the request runs alongside the rest of the report.
 * `undefined` while loading (or while the country is unknown), `null`
 * when the map or dashboard is unavailable, or when the country has no
 * calibration diagnostics (neither the US nor the UK), so it never asks.
 * An answer is returned only for the inputs it was found for: when they
 * change, it is `undefined` until the new answer is in, never the last.
 */
export function useCalibrationMatches(
  paths: string[],
  region: string | null | undefined,
  countryId: string | undefined
): CalibrationMatches | null | undefined {
  const pathsKey = paths.join('\n');
  const geography = geographyForRegion(region, countryId);
  const inputs = JSON.stringify([countryId ?? null, geography, pathsKey]);
  const [answer, setAnswer] = useState<{
    inputs: string;
    matches: CalibrationMatches | null | undefined;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    const setMatches = (matches: CalibrationMatches | null | undefined) =>
      setAnswer({ inputs, matches });
    const resolvedPaths = pathsKey ? pathsKey.split('\n') : [];
    if (!countryId) {
      setMatches(undefined);
      return;
    }
    if (!hasCalibrationDiagnostics(countryId)) {
      setMatches(null);
      return;
    }
    if (resolvedPaths.length === 0) {
      setMatches({
        releaseId: null,
        geography,
        modelVersion: '',
        reachedCount: 0,
        matches: [],
        ...(countryId === 'uk' ? { countryId } : {}),
      });
      return;
    }
    const match =
      countryId === 'uk'
        ? ukCalibrationMatchesForPaths(resolvedPaths, geography)
        : calibrationMatchesForPaths(resolvedPaths, geography);
    match.then((result) => {
      if (!cancelled) {
        setMatches(result);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [inputs, pathsKey, geography, countryId]);

  return answer?.inputs === inputs ? answer.matches : undefined;
}

/**
 * A state's (or UK nation's) overall data fit, whatever the reform
 * changes. `undefined` while loading, `null` when the dashboard is
 * unavailable; a national geography is not asked for.
 */
export function useGeographyCalibrationFit(
  geography: string | null,
  countryId: CalibrationCountry = 'us'
): GeographyCalibrationFit | null | undefined {
  const [fit, setFit] = useState<GeographyCalibrationFit | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    setFit(undefined);
    if (!geography || isNationalGeography(geography)) {
      return;
    }
    calibrationFitForGeography(geography, countryId).then((result) => {
      if (!cancelled) {
        setFit(result);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [geography, countryId]);

  return fit;
}

/**
 * A geography as a reader names it: "DC" reads "District of Columbia",
 * "United Kingdom" reads "the UK"; a UK nation is already its name.
 */
export function geographyName(geography: string): string {
  if (geography === 'US') {
    return 'the US';
  }
  if (geography === 'United Kingdom') {
    return 'the UK';
  }
  return STATE_NAMES[geography] ?? geography;
}

/** Programs, or programmes in a UK report. */
function programsWord(countryId: CalibrationCountry): string {
  return countryId === 'uk' ? 'programmes' : 'programs';
}

/** The pin a report carries, and why it may no longer describe the live check. */
export interface CalibrationPin {
  snapshot: ReportValidationSnapshot | null;
  drift: string[];
}

function PinNote({ pin }: { pin: CalibrationPin }) {
  if (!pin.snapshot) {
    return null;
  }
  const when = pin.snapshot.matchedAt.slice(0, 10);
  return (
    <Text style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}>
      {pin.drift.length === 0
        ? `Pinned ${when}; the release and model it was matched against are still current.`
        : `Pinned ${when}; since then ${pin.drift.join(' and ')}. The table shows the live comparison; the pinned one is historical.`}
    </Text>
  );
}

/** A target's name, opening its exact values; the dashboard id rides along as a tooltip. */
function TargetDetails({
  target,
  group,
  countryId = 'us',
  release = null,
}: {
  target: CalibrationTargetRow;
  group: string;
  countryId?: CalibrationCountry;
  /** The release the target came from, when it isn't the dashboard's default. */
  release?: string | null;
}) {
  const label = calibrationTargetLabel(target);
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button type="button" style={rowButtonStyle} title={target.name}>
          {label}
        </button>
      </DialogTrigger>
      <DialogContent aria-describedby={undefined}>
        <DialogTitle>Calibration target</DialogTitle>
        <Text style={detailStyle}>
          {group} · {label}
        </Text>
        <dl
          style={{
            display: 'grid',
            gridTemplateColumns: 'auto 1fr',
            gap: spacing.sm,
            margin: 0,
            fontSize: typography.fontSize.sm,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {[
            ['Target id', target.name],
            ['Source', target.sourceLabel ?? target.source],
            ['Geography', target.geography],
            ['Period', target.period ?? '—'],
            ['Measure', target.measure ?? '—'],
            ['Official', formatCalibrationValue(target.target, target, 'exact')],
            ['PolicyEngine', formatCalibrationValue(target.estimate, target, 'exact')],
            ['Gap', gapOf(target)],
          ].map(([field, value]) => (
            <div key={field} style={{ display: 'contents' }}>
              <dt>{field}</dt>
              <dd style={{ margin: 0, overflowWrap: 'anywhere' }}>{value}</dd>
            </div>
          ))}
        </dl>
        {target.sourceUrl && (
          <a href={target.sourceUrl} target="_blank" rel="noreferrer" style={linkStyle}>
            Read source
          </a>
        )}
        <a
          href={dashboardTargetsUrl({
            source: target.source,
            level: target.level,
            country: countryId,
            release,
          })}
          target="_blank"
          rel="noreferrer"
          style={linkStyle}
        >
          View target group in dashboard
        </a>
      </DialogContent>
    </Dialog>
  );
}

/** A target's period, values and gap, in the table's number columns. */
function TargetCells({ target }: { target: CalibrationTargetRow }) {
  return (
    <>
      <td style={numberCellStyle}>{target.period ?? '—'}</td>
      <td style={numberCellStyle}>{formatCalibrationValue(target.target, target)}</td>
      <td style={numberCellStyle}>{formatCalibrationValue(target.estimate, target)}</td>
      <td style={numberCellStyle}>{gapOf(target)}</td>
    </>
  );
}

/**
 * A target's heading outside a variable group: the variable it measures,
 * else its own label. A UK target reads as its programme, else the
 * dashboard's name for its table ("Survey of Personal Incomes").
 */
function targetGroup(
  target: CalibrationTargetRow,
  labels: Record<string, { label?: string | null }> | null | undefined
): string {
  const variable = target.policyengineVariables[0];
  if (target.variableLabel) {
    const label = (variable && ukCalibrationProgramLabel(variable)) || target.variableLabel;
    if (label) {
      return label;
    }
  }
  return variable
    ? calibrationVariableLabel(variable, labels?.[variable]?.label)
    : calibrationVariableLabel(target.variable.trim().replaceAll(' ', '_'));
}

/**
 * How well the data fits a state (or UK nation) overall, whatever the
 * reform changes: how many targets, the share that fits closely, the
 * weighted error, and the worst fits by name, with the dashboard's view
 * of the state. Context after the reform's own targets.
 */
export function GeographyFitSection({
  geography,
  countryId = 'us',
  currentLawAlone = false,
}: {
  geography: string;
  countryId?: CalibrationCountry;
  /** The report runs current law alone: it has no reform to speak of. */
  currentLawAlone?: boolean;
}) {
  const fit = useGeographyCalibrationFit(geography, countryId);
  const variables = useSelector((state: RootState) => state.metadata.variables);
  // On v2 the variables (target names) load in the background; wait for them.
  const variablesStatus = useV3Variables();
  const name = geographyName(geography);
  const heading = <ValidationSubheading>{name} data fit</ValidationSubheading>;
  if (variablesStatus.status === 'loading') {
    return (
      <>
        {heading}
        <ValidationLoading label="Loading variable names" />
      </>
    );
  }
  if (variablesStatus.status === 'error') {
    return (
      <>
        {heading}
        <VariableNamesFailed onRetry={variablesStatus.retry} />
      </>
    );
  }
  if (fit === undefined) {
    return (
      <>
        {heading}
        <ValidationLoading label={`Checking ${name} calibration targets`} />
      </>
    );
  }
  if (fit === null || fit.targetCount === 0) {
    return (
      <>
        {heading}
        <ValidationNote>
          {fit === null
            ? `The ${name} calibration targets are temporarily unavailable.`
            : `The data has no calibration target in ${name}.`}
        </ValidationNote>
      </>
    );
  }
  return (
    <>
      {heading}
      <ValidationNote>
        How well the data fits {name} overall
        {currentLawAlone ? '. ' : ', whatever the reform changes. '}
        {fit.targetCount.toLocaleString('en-US')} targets, {percentText(fit.closeFitShare)} within{' '}
        {percentText(CLOSE_FIT_ERROR)} of the official value; mean gap{' '}
        {percentText(fit.meanAbsRelativeError)}, weighted by target size.
      </ValidationNote>
      <EvidenceTable
        label={`Worst-fit calibration targets in ${name}`}
        columns={CALIBRATION_COLUMNS}
      >
        {fit.worst.map((target) => {
          const group = targetGroup(target, variables);
          return (
            <tr key={target.name} style={rowStyle}>
              <th scope="row" style={labelCellStyle}>
                <span style={{ display: 'block' }}>{group}</span>
                <CellNote>
                  <TargetDetails
                    target={target}
                    group={group}
                    countryId={countryId}
                    release={dashboardRelease(geography, countryId, fit.releaseId)}
                  />
                </CellNote>
              </th>
              <TargetCells target={target} />
            </tr>
          );
        })}
      </EvidenceTable>
      {/* The dashboard reads no geography from its URL, so the reader picks the state there. */}
      <a
        href={
          countryId === 'uk'
            ? dashboardTargetsUrl({ level: 'country', country: 'uk' })
            : dashboardTargetsUrl({
                level: 'state',
                release: dashboardRelease(geography, countryId, fit.releaseId),
              })
        }
        target="_blank"
        rel="noreferrer"
        style={linkStyle}
      >
        {countryId === 'uk' ? 'View UK targets in dashboard' : 'View state targets in dashboard'}
      </a>
      <Text style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}>
        Choose {geography} under Geography there to see only {name}.
      </Text>
    </>
  );
}

/**
 * One calibration group's target rows: its headline totals and largest
 * gaps first (calibrationPreviewTargets), the rest after "Show all".
 */
function CalibrationGroupTargets({
  targets,
  group,
  countryId,
  release,
}: {
  targets: CalibrationTargetRow[];
  group: string;
  countryId: CalibrationCountry;
  release: string | null;
}) {
  const [showAll, setShowAll] = useState(false);
  const { ordered, previewCount } = calibrationPreviewTargets(targets);
  const visible = showAll ? ordered : ordered.slice(0, previewCount);
  return (
    <>
      {visible.map((target) => (
        <tr key={target.name}>
          <th scope="row" style={labelCellStyle}>
            <TargetDetails target={target} group={group} countryId={countryId} release={release} />
          </th>
          <TargetCells target={target} />
        </tr>
      ))}
      {ordered.length > previewCount && (
        <tr>
          <td colSpan={CALIBRATION_COLUMNS.length} style={{ padding: `${spacing.xs} 0` }}>
            <button
              type="button"
              style={rowButtonStyle}
              aria-expanded={showAll}
              onClick={() => setShowAll((value) => !value)}
            >
              {showAll
                ? `Show the first ${previewCount} ${group} targets`
                : `Show all ${ordered.length} ${group} targets`}
            </button>
          </td>
        </tr>
      )}
    </>
  );
}

export function CalibrationMatchSection({
  matches,
  pin,
  currentLawAlone = false,
}: {
  matches: CalibrationMatches | null | undefined;
  pin?: CalibrationPin;
  /** The report runs current law alone: no changed parameter picks a target. */
  currentLawAlone?: boolean;
}) {
  const variables = useSelector((state: RootState) => state.metadata.variables);
  // On v2 the variables (target names) load in the background; wait for them.
  const variablesStatus = useV3Variables();
  const countryId: CalibrationCountry = matches?.countryId ?? 'us';
  const uk = countryId === 'uk';
  // UK nations and the UK itself are the dashboard's "country" level.
  const level = matches
    ? uk
      ? 'country'
      : matches.geography === 'US'
        ? 'national'
        : 'state'
    : null;
  const card = (content: React.ReactNode) => (
    <ValidationCard
      id="data-calibration"
      title="Data calibration"
      href={dashboardTargetsUrl({
        level,
        country: countryId,
        release: dashboardRelease(matches?.geography, countryId, matches?.releaseId),
      })}
      linkLabel="View dashboard"
    >
      {content}
      {/* A state's (or nation's) overall fit follows the reform's own targets, as context. */}
      {matches && !isNationalGeography(matches.geography) && (
        <GeographyFitSection
          geography={matches.geography}
          countryId={countryId}
          currentLawAlone={currentLawAlone}
        />
      )}
    </ValidationCard>
  );
  if (matches === null) {
    return card(<ValidationNote>Calibration checks are temporarily unavailable.</ValidationNote>);
  }
  if (matches === undefined) {
    return card(<ValidationLoading label="Checking calibration targets" />);
  }
  if (variablesStatus.status === 'loading') {
    return card(<ValidationLoading label="Loading variable names" />);
  }
  if (variablesStatus.status === 'error') {
    return card(<VariableNamesFailed onRetry={variablesStatus.retry} />);
  }
  const placeName = geographyName(matches.geography);
  const related = matches.matches.length === 0 ? (matches.related ?? []) : [];
  if (currentLawAlone && matches.matches.length === 0 && related.length === 0) {
    return card(<ValidationNote>No calibration target is matched to this report.</ValidationNote>);
  }
  if (matches.reachedCount === 0 && uk) {
    // The UK programme table knows no programme these parameters change.
    return card(
      <ValidationNote>
        No calibration target measures the programmes this reform changes.
      </ValidationNote>
    );
  }
  if (matches.reachedCount === 0) {
    // Not "nothing measures it": the model map has no record of what it moves.
    return card(
      <ValidationNote>
        The model&apos;s dependency map does not trace the parameters this reform changes, so no
        calibration target can be matched to it.
      </ValidationNote>
    );
  }
  if (matches.matches.length === 0 && related.length === 0) {
    // Silence would read as "fine"; loose matches would read as evidence.
    return card(
      <ValidationNote>
        No calibration target measures the {programsWord(countryId)} this reform changes.
      </ValidationNote>
    );
  }
  const table = (label: string, list: typeof matches.matches) => (
    <EvidenceTable label={label} columns={CALIBRATION_COLUMNS} grouped>
      {list.map((match) => {
        const sources = [
          ...new Set(match.targets.map((target) => target.sourceLabel ?? target.source)),
        ].join(', ');
        const group =
          (uk && ukCalibrationProgramLabel(match.variable)) ||
          calibrationVariableLabel(match.variable, variables?.[match.variable]?.label);
        // A UK group spans the report's nation and the wider areas around it.
        const where = matches.geographies
          ? [...new Set(match.targets.map((target) => target.geography))].join(', ')
          : matches.geography;
        return (
          <tbody key={match.variable}>
            <tr style={rowStyle}>
              <th
                scope="rowgroup"
                colSpan={CALIBRATION_COLUMNS.length}
                style={{ ...labelCellStyle, paddingBottom: 0 }}
              >
                <span style={{ fontWeight: typography.fontWeight.semibold }}>{group}</span>
                <CellNote>
                  <span>
                    {sources} · {where}
                  </span>{' '}
                  ·{' '}
                  <a
                    href={dashboardTargetsUrl({
                      source: match.worst.source,
                      level: uk ? match.worst.level : level,
                      country: countryId,
                      release: dashboardRelease(matches.geography, countryId, matches.releaseId),
                    })}
                    target="_blank"
                    rel="noreferrer"
                    style={{ ...linkStyle, fontSize: typography.fontSize.xs }}
                  >
                    View targets
                  </a>
                </CellNote>
              </th>
            </tr>
            <CalibrationGroupTargets
              targets={match.targets}
              group={group}
              countryId={countryId}
              release={dashboardRelease(matches.geography, countryId, matches.releaseId)}
            />
          </tbody>
        );
      })}
    </EvidenceTable>
  );

  return card(
    <>
      {related.length > 0 ? (
        <>
          {/* Not "no target measures it": these targets are measured, just not of a changed program. */}
          <ValidationNote>
            These targets in {placeName} do not measure a {uk ? 'programme' : 'program'} this reform
            changes, but the change reaches them through the model:
          </ValidationNote>
          {table('Related calibration targets', related)}
        </>
      ) : (
        table('Calibration targets', matches.matches)
      )}
      <details style={detailStyle}>
        <summary style={summaryStyle}>Data release</summary>
        <Text style={detailStyle}>
          {matches.releaseId ?? 'Not recorded'}
          {matches.modelVersion ? ` · policyengine-us ${matches.modelVersion}` : ''}
        </Text>
      </details>
      {pin && <PinNote pin={pin} />}
    </>
  );
}
