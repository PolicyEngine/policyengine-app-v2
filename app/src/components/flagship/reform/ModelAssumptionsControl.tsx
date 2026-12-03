import { useState } from 'react';
import { IconAdjustmentsHorizontal, IconPlus, IconX } from '@tabler/icons-react';
import {
  Button,
  Input,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Stack,
  Text,
} from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useV3ModelAssumptions } from '@/hooks/useV3ModelAssumptions';
import type { DraftProvision, DraftSavedDynamic } from '@/libs/draftReform';
import {
  dynamicParameterName,
  filterModelAssumptions,
} from '@/libs/flagship/modelAssumptionCatalog';
import { currentLawIn } from '@/libs/flagship/reportProvenance';
import { formatCurrentLaw } from '@/utils/parameterValues';
import ValueInput from './ValueInput';

interface ModelAssumptionsControlProps {
  /** The dynamic parameters set for the run, with their values. */
  dynamics: DraftProvision[];
  /** The year the run simulates: a parameter added starts at current law in it. */
  year: number;
  /** Sets a dynamic parameter: one added from the search, or a new value for one set. */
  onSet: (dynamic: DraftProvision, value: unknown) => void;
  onRemove: (path: string) => void;
  disabled?: boolean;
  /** The saved dynamic the values came from or were saved as, and their name. */
  savedDynamic?: DraftSavedDynamic;
  /**
   * Called with a new name, a saved dynamic chosen (with its values, which
   * replace those set), or a save that succeeded. Without it the side sheet
   * offers no saved dynamics.
   */
  onSavedDynamicChange?: (savedDynamic: DraftSavedDynamic, dynamics?: DraftProvision[]) => void;
}

const LIST_STYLE = {
  display: 'flex',
  flexDirection: 'column',
  margin: 0,
  padding: 0,
} as const;

/**
 * The run's dynamic parameters (labelled "Model assumptions"): a button
 * beside the run's other settings, counting those set, that opens a side
 * sheet listing them with their values and a search of the rest. On the
 * API v2 routes they are kept apart from the reform's changes, which the
 * policy editor edits; a saved reform never holds them.
 */
export default function ModelAssumptionsControl({
  dynamics,
  year,
  onSet,
  onRemove,
  disabled = false,
}: ModelAssumptionsControlProps) {
  const countryId = useCurrentCountry();
  const { status, catalog, retry } = useV3ModelAssumptions();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const nameOf = (dynamic: Pick<DraftProvision, 'path' | 'breadcrumb'>) => {
    const name = dynamicParameterName(catalog, dynamic.path);
    // Until the category loads, a parameter set before keeps the name it was set with.
    return name === dynamic.path && dynamic.breadcrumb ? dynamic.breadcrumb : name;
  };
  const setPaths = new Set(dynamics.map((dynamic) => dynamic.path));
  const results = filterModelAssumptions(catalog, query).filter(
    (entry) => catalog.addablePaths.has(entry.path) && !setPaths.has(entry.path)
  );

  const add = (path: string) => {
    const baselineValue = currentLawIn(catalog.parameters[path]?.values, String(year), countryId);
    onSet(
      {
        path,
        breadcrumb: dynamicParameterName(catalog, path),
        unit: catalog.parameters[path]?.unit ?? null,
        baselineValue,
        value: baselineValue,
      },
      baselineValue
    );
    setQuery('');
  };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <Button variant="outline" onClick={() => setOpen(true)} disabled={disabled}>
        <IconAdjustmentsHorizontal size={16} aria-hidden />
        {dynamics.length > 0 ? `Model assumptions (${dynamics.length} set)` : 'Model assumptions'}
      </Button>
      <SheetContent
        side="right"
        className="tw:w-full tw:overflow-y-auto tw:sm:max-w-md"
        style={{ fontFamily: typography.fontFamily.primary }}
      >
        <SheetHeader>
          <SheetTitle>Model assumptions</SheetTitle>
          <SheetDescription>
            How people and businesses respond to the reform in this run, such as labour supply
            responses. They are set for the run and kept apart from the reform's policy changes.
          </SheetDescription>
        </SheetHeader>
        <Stack style={{ gap: spacing.lg, padding: `0 ${spacing.lg} ${spacing.lg}` }}>
          {status === 'error' ? (
            <Stack role="alert" style={{ gap: spacing.sm, alignItems: 'flex-start' }}>
              <Text style={{ fontSize: typography.fontSize.sm, color: colors.error }}>
                Could not load the model assumptions
              </Text>
              <Button size="sm" variant="outline" onClick={() => retry()}>
                Try again
              </Button>
            </Stack>
          ) : null}
          {dynamics.length > 0 && (
            <ul style={{ ...LIST_STYLE, gap: spacing.md }}>
              {dynamics.map((dynamic) => {
                const name = nameOf(dynamic);
                const parameter = catalog.parameters[dynamic.path];
                return (
                  <li
                    key={dynamic.path}
                    style={{
                      listStyle: 'none',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: spacing.xs,
                      paddingBottom: spacing.md,
                      borderBottom: `1px solid ${colors.border.light}`,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: spacing.sm }}>
                      <Text
                        style={{
                          flex: 1,
                          fontSize: typography.fontSize.sm,
                          color: colors.text.primary,
                        }}
                      >
                        {name}
                      </Text>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Remove ${name}`}
                        onClick={() => onRemove(dynamic.path)}
                      >
                        <IconX size={14} aria-hidden />
                      </Button>
                    </div>
                    {parameter ? (
                      <ValueInput
                        param={parameter}
                        value={dynamic.value}
                        onChange={(value) => onSet(dynamic, value)}
                        ariaLabel={`New value for ${name}`}
                      />
                    ) : (
                      <Text style={{ fontSize: typography.fontSize.sm }}>
                        {formatCurrentLaw(dynamic.value, dynamic.unit)}
                      </Text>
                    )}
                    <Text style={{ fontSize: typography.fontSize.xs, color: colors.text.tertiary }}>
                      Current law: {formatCurrentLaw(dynamic.baselineValue, dynamic.unit)}
                    </Text>
                  </li>
                );
              })}
            </ul>
          )}
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search model assumptions"
            aria-label="Search model assumptions"
          />
          {status === 'loading' ? (
            <Text
              role="status"
              aria-label="Loading model assumptions"
              style={{ fontSize: typography.fontSize.sm, color: colors.text.secondary }}
            >
              Loading model assumptions…
            </Text>
          ) : status === 'ready' && results.length === 0 ? (
            <Text style={{ fontSize: typography.fontSize.sm, color: colors.text.secondary }}>
              {query.trim() ? 'No model assumptions match.' : 'Every model assumption is set.'}
            </Text>
          ) : (
            <ul aria-label="Model assumptions to add" style={{ ...LIST_STYLE, gap: spacing.xs }}>
              {results.map((entry) => {
                const name = dynamicParameterName(catalog, entry.path);
                return (
                  <li key={entry.path} style={{ listStyle: 'none' }}>
                    <button
                      type="button"
                      aria-label={`Add ${name}`}
                      onClick={() => add(entry.path)}
                      className="tw:max-sm:min-h-10 tw:hover:bg-gray-100"
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: spacing.sm,
                        width: '100%',
                        padding: spacing.sm,
                        border: 'none',
                        borderRadius: 6,
                        background: 'none',
                        cursor: 'pointer',
                        textAlign: 'left',
                        fontFamily: typography.fontFamily.primary,
                        fontSize: typography.fontSize.sm,
                        color: colors.text.primary,
                      }}
                    >
                      <IconPlus size={14} aria-hidden style={{ marginTop: 3, flexShrink: 0 }} />
                      <span>{name}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Stack>
      </SheetContent>
    </Sheet>
  );
}
