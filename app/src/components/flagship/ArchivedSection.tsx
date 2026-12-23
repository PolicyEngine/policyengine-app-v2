import { useId, useState, type ReactNode } from 'react';
import {
  IconArrowBackUp,
  IconArrowRight,
  IconChevronDown,
  IconChevronRight,
} from '@tabler/icons-react';
import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import ReformReports from '@/components/flagship/ReformReports';
import {
  SavedDynamicEntry,
  useSavedDynamicsList,
} from '@/components/flagship/SavedDynamicsSection';
import { Button, Text, Title } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import type { CountryId } from '@/libs/countries';
import { matchesLibrarySearch } from '@/libs/flagship/librarySearch';
import type { Reform } from '@/types/ingredients/Reform';

const secondaryText = {
  fontSize: typography.fontSize.sm,
  color: colors.text.secondary,
} as const;

const itemStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: spacing.sm,
  padding: spacing.md,
  border: `1px solid ${colors.border.light}`,
  borderRadius: spacing.radius.feature,
  background: colors.background.primary,
} as const;

const listStyle = {
  listStyle: 'none',
  margin: 0,
  padding: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: spacing.sm,
} as const;

export interface ArchivedSectionProps {
  countryId: CountryId;
  /** The page's search, which each group follows as the lists above it do. */
  query: string;
  /** The saved reforms their owner archived. */
  reforms: Reform[];
  /** A saved reform's reports, as its page lists them. */
  reportsFor: (reformId: string) => FlagshipReportRecord[];
  /** A saved reform's name, for the reform a report was compared with. */
  reformName: (reformId: string) => string | null | undefined;
  /** Opens a reform's page, as its card in the grid does. */
  onOpenReform: (reform: Reform) => void;
  /** Brings a reform back to the grid, with its reports. */
  onBringBackReform: (reform: Reform) => void;
  /** The reform being brought back, until its save ends. */
  pendingReformId: string | null | undefined;
  /** The reform whose bring back failed last, until another save starts. */
  failedReformId: string | null | undefined;
  /** Whether saved dynamics are listed: on API v2's routes, where they exist. */
  withDynamics: boolean;
}

/**
 * "Archived", at the bottom of "Your library": what its owner archived, in
 * groups. "Reforms" lists each archived reform with the reports its page
 * lists, which move with it without being archived themselves, and
 * "Dynamics" each archived saved dynamic with the parameters it sets. Each
 * can be opened or brought back; nothing here deletes anything.
 *
 * Closed at first, and not drawn when nothing is archived. The page's
 * search filters each group as it filters the lists above it.
 */
export default function ArchivedSection({
  countryId,
  query,
  reforms,
  reportsFor,
  reformName,
  onOpenReform,
  onBringBackReform,
  pendingReformId,
  failedReformId,
  withDynamics,
}: ArchivedSectionProps) {
  const [open, setOpen] = useState(false);
  const headingId = useId();
  const contentId = useId();
  const dynamics = useSavedDynamicsList({ enabled: withDynamics });
  const archivedDynamics = withDynamics
    ? (dynamics.list.data ?? []).filter((savedDynamic) => savedDynamic.archived)
    : [];

  if (reforms.length === 0 && archivedDynamics.length === 0) {
    return null;
  }

  const visibleReforms = reforms.filter((reform) =>
    matchesLibrarySearch(query, reform.label || 'Untitled reform')
  );
  const visibleDynamics = archivedDynamics.filter((savedDynamic) =>
    dynamics.matches(savedDynamic, query)
  );

  return (
    <section
      aria-labelledby={headingId}
      style={{ display: 'flex', flexDirection: 'column', gap: spacing.sm }}
    >
      <Title id={headingId} order={2} style={{ margin: 0 }}>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={open ? contentId : undefined}
          onClick={() => setOpen((wasOpen) => !wasOpen)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: spacing.xs,
            padding: 0,
            border: 'none',
            background: 'none',
            font: 'inherit',
            color: 'inherit',
            cursor: 'pointer',
          }}
        >
          {open ? (
            <IconChevronDown size={18} aria-hidden />
          ) : (
            <IconChevronRight size={18} aria-hidden />
          )}
          Archived
        </button>
      </Title>
      {open && (
        <div id={contentId} style={{ display: 'flex', flexDirection: 'column', gap: spacing.md }}>
          <Text style={{ ...secondaryText, margin: 0 }}>
            What you archived, out of the lists above. Links to it still open, and Bring back
            returns it.
          </Text>
          {visibleReforms.length === 0 && visibleDynamics.length === 0 && (
            <Text style={{ ...secondaryText, margin: 0 }}>Nothing archived matches.</Text>
          )}
          {visibleReforms.length > 0 && (
            <ArchivedGroup title="Reforms">
              {visibleReforms.map((reform) => (
                <ArchivedReform
                  key={reform.id}
                  countryId={countryId}
                  reform={reform}
                  reports={reportsFor(reform.id!)}
                  reformName={reformName}
                  onOpen={() => onOpenReform(reform)}
                  onBringBack={() => onBringBackReform(reform)}
                  bringingBack={pendingReformId === reform.id}
                  bringBackFailed={failedReformId === reform.id}
                />
              ))}
            </ArchivedGroup>
          )}
          {visibleDynamics.length > 0 && (
            <ArchivedGroup title="Dynamics">
              {visibleDynamics.map((savedDynamic) => (
                <SavedDynamicEntry
                  key={savedDynamic.id}
                  savedDynamic={savedDynamic}
                  parameterLabels={savedDynamic.parameters.map((parameter) =>
                    dynamics.parameterLabel(parameter.name)
                  )}
                  store={dynamics.store}
                  onChanged={dynamics.refresh}
                />
              ))}
            </ArchivedGroup>
          )}
        </div>
      )}
    </section>
  );
}

/** One kind of archived item, under its heading. */
function ArchivedGroup({ title, children }: { title: string; children: ReactNode }) {
  const headingId = useId();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.sm }}>
      <Title id={headingId} order={3} style={{ margin: 0 }}>
        {title}
      </Title>
      <ul aria-labelledby={headingId} style={listStyle}>
        {children}
      </ul>
    </div>
  );
}

/** An archived reform: its name, its page, "Bring back", and its reports under it. */
function ArchivedReform({
  countryId,
  reform,
  reports,
  reformName,
  onOpen,
  onBringBack,
  bringingBack,
  bringBackFailed,
}: {
  countryId: CountryId;
  reform: Reform;
  reports: FlagshipReportRecord[];
  reformName: (reformId: string) => string | null | undefined;
  onOpen: () => void;
  onBringBack: () => void;
  bringingBack: boolean;
  bringBackFailed: boolean;
}) {
  const name = reform.label || 'Untitled reform';
  return (
    <li aria-label={name} style={itemStyle}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: spacing.sm,
        }}
      >
        <Text style={{ fontWeight: typography.fontWeight.semibold, margin: 0 }}>{name}</Text>
        <div style={{ display: 'flex', alignItems: 'center', gap: spacing.xs }}>
          <Button size="sm" variant="ghost" disabled={bringingBack} onClick={onBringBack}>
            <IconArrowBackUp size={14} aria-hidden />
            Bring back
          </Button>
          <Button size="sm" variant="outline" onClick={onOpen}>
            Open reform
            <IconArrowRight size={14} aria-hidden />
          </Button>
        </div>
      </div>
      <ReformReports countryId={countryId} reports={reports} reformName={reformName} />
      {bringBackFailed && (
        <Text role="alert" style={{ ...secondaryText, margin: 0, color: colors.error }}>
          Could not bring the reform back. Try again.
        </Text>
      )}
    </li>
  );
}
