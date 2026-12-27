import type { RunReportProvision } from '@/libs/flagship/runReport';
import type { ReportGrowthSettingsBody, ReportGrowthSettingsWire } from '@/types/v2User';

/**
 * The growth settings of a report's indexed changes, kept with the saved
 * report for now (D1 · 12), as they were before saved reports stopped
 * keeping a copy of the reform's changes.
 *
 * Build indexes a value set from one year on (see uprating.ts): it works
 * out one value a year from an index, and the reform policy keeps only
 * those yearly values. The settings that produced them (which index, from
 * when, on which base year, and how grown values round) exist nowhere
 * else, so the saved report keeps them, by parameter. Edit in Build and
 * the missing-parameter transfer put each back on its change, so the
 * change reopens as indexed, and the Reforms page's Re-run keeps them on
 * the new report. Nothing recomputes the values from them: a re-run keeps
 * the policy's yearly values, and the Modify reform panel's Save and
 * recompute runs the values it shows. Project 17 moves the settings
 * into policies and removes this.
 */

/** One change's growth settings, named as Build's draft names them (see DraftProvision). */
export interface ProvisionGrowthSettings {
  /** 'current_law', or an index's parameter path; never 'fixed', which is no growth. */
  growth: string;
  growthStart?: number;
  growthBase?: number;
  growthRoundTo?: number;
  growthRound?: 'nearest' | 'down' | 'up';
}

/** The growth settings of a report's indexed changes, by parameter path. */
export type ReportGrowthSettings = Record<string, ProvisionGrowthSettings>;

type ProvisionGrowth = Pick<
  RunReportProvision,
  'path' | 'growth' | 'growthStart' | 'growthBase' | 'growthRoundTo' | 'growthRound'
>;

/** Whether a growth moves the value: set, and not held fixed. */
const grows = (growth: string | null | undefined): growth is string =>
  !!growth && growth !== 'fixed';

/** A change's own growth settings, each only when set; none when it is not indexed. */
function provisionGrowthSettings(provision: ProvisionGrowth): ProvisionGrowthSettings | null {
  if (!grows(provision.growth)) {
    return null;
  }
  return {
    growth: provision.growth,
    ...(provision.growthStart !== undefined && { growthStart: provision.growthStart }),
    ...(provision.growthBase !== undefined && { growthBase: provision.growthBase }),
    ...(provision.growthRoundTo !== undefined && { growthRoundTo: provision.growthRoundTo }),
    ...(provision.growthRound !== undefined && { growthRound: provision.growthRound }),
  };
}

/** The growth settings of a run's indexed changes; empty when none is indexed. */
export function reportGrowthSettingsOf(provisions: ProvisionGrowth[]): ReportGrowthSettings {
  const settingsByPath: ReportGrowthSettings = {};
  for (const provision of provisions) {
    const settings = provisionGrowthSettings(provision);
    if (settings) {
      settingsByPath[provision.path] = settings;
    }
  }
  return settingsByPath;
}

/** Whether a report's settings index any change. */
export function hasReportGrowthSettings(
  growthSettings: ReportGrowthSettings | null | undefined
): growthSettings is ReportGrowthSettings {
  return !!growthSettings && Object.keys(growthSettings).length > 0;
}

/**
 * Each change with the growth settings the saved report keeps for its
 * parameter, as Build set them; a change with none is left as it is. The
 * values stay the policy's: the settings only say how they were worked out.
 */
export function withReportGrowthSettings<Provision extends { path: string }>(
  provisions: Provision[],
  growthSettings: ReportGrowthSettings | null | undefined
): Provision[] {
  if (!hasReportGrowthSettings(growthSettings)) {
    return provisions;
  }
  return provisions.map((provision) => {
    const settings = Object.hasOwn(growthSettings, provision.path)
      ? growthSettings[provision.path]
      : undefined;
    return settings ? { ...provision, ...settings } : provision;
  });
}

/**
 * The settings as `/v2/user-reports` takes them: one `provisions` item per
 * indexed change, its `path` and the growth keys it sets, under the names
 * saved reports always used.
 */
export function reportGrowthSettingsToWire(
  growthSettings: ReportGrowthSettings
): ReportGrowthSettingsBody[] {
  return Object.entries(growthSettings).map(([path, settings]) => ({
    path,
    growth: settings.growth,
    ...(settings.growthStart !== undefined && { growth_start: settings.growthStart }),
    ...(settings.growthBase !== undefined && { growth_base: settings.growthBase }),
    ...(settings.growthRoundTo !== undefined && { growth_round_to: settings.growthRoundTo }),
    ...(settings.growthRound !== undefined && { growth_round: settings.growthRound }),
  }));
}

/** Whether a `provisions` item is an object naming its parameter, as API v2 returns each one. */
const isGrowthSettingsItem = (item: unknown): item is ReportGrowthSettingsWire =>
  typeof item === 'object' &&
  item !== null &&
  typeof (item as { path?: unknown }).path === 'string';

/**
 * The settings a saved report's row carries (`provisions`), in Build's
 * names: a change held fixed is no growth, and a setting the row leaves out
 * stays unset, so Build uses its default. The report schema checks each one.
 */
export function reportGrowthSettingsFromWire(
  wire: ReportGrowthSettingsWire[] | null | undefined
): ReportGrowthSettings | undefined {
  if (!Array.isArray(wire)) {
    return undefined;
  }
  const growthSettings = reportGrowthSettingsOf(
    wire.filter(isGrowthSettingsItem).map((item) => ({
      path: item.path,
      growth: item.growth,
      growthStart: item.growth_start ?? undefined,
      growthBase: item.growth_base ?? undefined,
      growthRoundTo: item.growth_round_to ?? undefined,
      growthRound: (item.growth_round ?? undefined) as ProvisionGrowthSettings['growthRound'],
    }))
  );
  return hasReportGrowthSettings(growthSettings) ? growthSettings : undefined;
}
