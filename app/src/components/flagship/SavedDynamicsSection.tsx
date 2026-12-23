import { useState, type FormEvent } from 'react';
import { IconArchive, IconArrowBackUp, IconPencil } from '@tabler/icons-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { SavedDynamicStore } from '@/api/savedDynamicStore';
import { ErrorState } from '@/components/flagship/states';
import { Button, Input, Text, Title } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useV3SavedWork } from '@/hooks/useFlagshipStores';
import { savedDynamicQueryKeys, useSavedDynamicStore } from '@/hooks/useSavedDynamicStore';
import { useV3ModelAssumptions } from '@/hooks/useV3ModelAssumptions';
import {
  SAVED_DYNAMIC_NAME_MAX_LENGTH,
  savedDynamicName,
  UNTITLED_DYNAMIC,
} from '@/libs/flagship/draftLabels';
import type { SavedDynamic } from '@/types/ingredients/SavedDynamic';

const secondaryText = {
  fontSize: typography.fontSize.sm,
  color: colors.text.secondary,
} as const;

/**
 * This session's saved dynamics, archived ones included, as the library
 * lists them: read under the key Build's "Load saved" reads them under
 * (none while `enabled` is false), each parameter's label, the search the
 * lists share, and a way to read them again after a change.
 */
export function useSavedDynamicsList({ enabled = true }: { enabled?: boolean } = {}) {
  const countryId = useCurrentCountry();
  const { scope } = useV3SavedWork();
  const store = useSavedDynamicStore();
  const { catalog } = useV3ModelAssumptions();
  const queryClient = useQueryClient();

  const list = useQuery({
    queryKey: savedDynamicQueryKeys.mine(scope, countryId),
    queryFn: () => store.findMine(countryId),
    enabled,
  });

  // A label waits for the dynamic-parameter category; until then, the path.
  const parameterLabel = (path: string) => catalog.parameters[path]?.label || path;
  /** Whether the page's search (`query`) is in the saved dynamic's name or a parameter's label. */
  const matches = (savedDynamic: SavedDynamic, query: string) => {
    const searched = query.trim().toLowerCase();
    return (
      !searched ||
      [
        savedDynamicName(savedDynamic),
        ...savedDynamic.parameters.map((parameter) => parameterLabel(parameter.name)),
      ].some((text) => text.toLowerCase().includes(searched))
    );
  };

  return {
    list,
    store,
    parameterLabel,
    matches,
    refresh: () => queryClient.invalidateQueries({ queryKey: savedDynamicQueryKeys.all }),
  };
}

/**
 * The library's saved dynamics: each one's name and the dynamic
 * parameters it sets, with rename and archive. Build's model assumptions
 * panel loads one ("Load saved"), not here. `query` is the page's search, which
 * matches names and parameter labels. Archived ones are listed under
 * "Archived" instead (ArchivedSection).
 *
 * Drawn only once the list holds a saved dynamic that isn't archived:
 * nothing while it loads or when there are none. A list that could not be
 * read still shows, with its way to try again.
 */
export default function SavedDynamicsSection({ query }: { query: string }) {
  const { list, store, parameterLabel, matches, refresh } = useSavedDynamicsList();
  const { data: savedDynamics, isPending, isError, refetch } = list;
  const listed = (savedDynamics ?? []).filter((savedDynamic) => !savedDynamic.archived);
  const visible = listed.filter((savedDynamic) => matches(savedDynamic, query));

  if (!isError && (isPending || listed.length === 0)) {
    return null;
  }

  return (
    <section
      aria-labelledby="saved-dynamics-heading"
      style={{ display: 'flex', flexDirection: 'column', gap: spacing.sm }}
    >
      <Title id="saved-dynamics-heading" order={2} style={{ margin: 0 }}>
        Dynamics
      </Title>
      <Text style={secondaryText}>
        Saved values for dynamic parameters, which set how the model simulates a policy. Choose one
        under Model assumptions in Build.
      </Text>

      {isError && (
        <ErrorState compact title="Could not load your dynamics" onRetry={() => refetch()} />
      )}
      {listed.length > 0 && visible.length === 0 && (
        <Text style={secondaryText}>No dynamics match.</Text>
      )}
      {visible.length > 0 && (
        <ul
          style={{
            listStyle: 'none',
            margin: 0,
            padding: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: spacing.sm,
          }}
        >
          {visible.map((savedDynamic) => (
            <SavedDynamicEntry
              key={savedDynamic.id}
              savedDynamic={savedDynamic}
              parameterLabels={savedDynamic.parameters.map((parameter) =>
                parameterLabel(parameter.name)
              )}
              store={store}
              onChanged={refresh}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * One saved dynamic: its name and parameters, renamed in place or archived
 * at once; an archived one (under "Archived") is only brought back.
 */
export function SavedDynamicEntry({
  savedDynamic,
  parameterLabels,
  store,
  onChanged,
}: {
  savedDynamic: SavedDynamic;
  parameterLabels: string[];
  store: SavedDynamicStore;
  /** Called once a rename, archive or bring back succeeded, to read the list again. */
  onChanged: () => unknown;
}) {
  const name = savedDynamicName(savedDynamic);
  const savedDynamicId = savedDynamic.id!;
  const archived = !!savedDynamic.archived;
  const [renaming, setRenaming] = useState(false);
  const [nameDraft, setNameDraft] = useState('');

  const renameMutation = useMutation({
    mutationFn: (label: string | null) => store.update(savedDynamicId, { label }),
    onSuccess: () => {
      setRenaming(false);
      onChanged();
    },
  });
  // Nothing asks first: "Bring back" undoes it.
  const archiveMutation = useMutation({
    mutationFn: (archive: boolean) => store.update(savedDynamicId, { archived: archive }),
    onSuccess: () => onChanged(),
  });

  const startRenaming = () => {
    setNameDraft(savedDynamic.label ?? '');
    renameMutation.reset();
    setRenaming(true);
  };
  const saveName = (event: FormEvent) => {
    event.preventDefault();
    const label = nameDraft.trim() || null;
    if (label === (savedDynamic.label?.trim() || null)) {
      setRenaming(false);
      return;
    }
    renameMutation.mutate(label);
  };

  return (
    <li
      aria-label={name}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: spacing.xs,
        padding: spacing.md,
        border: `1px solid ${colors.border.light}`,
        borderRadius: spacing.radius.feature,
        background: colors.background.primary,
      }}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: spacing.sm,
        }}
      >
        {renaming ? (
          <form
            onSubmit={saveName}
            style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm }}
          >
            <Input
              aria-label="Name"
              value={nameDraft}
              maxLength={SAVED_DYNAMIC_NAME_MAX_LENGTH}
              placeholder={UNTITLED_DYNAMIC}
              onChange={(event) => setNameDraft(event.target.value)}
              style={{ width: 280, maxWidth: '100%' }}
              autoFocus
            />
            <Button type="submit" size="sm" disabled={renameMutation.isPending}>
              Save
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={renameMutation.isPending}
              onClick={() => setRenaming(false)}
            >
              Cancel
            </Button>
          </form>
        ) : (
          <Text style={{ fontWeight: typography.fontWeight.semibold, margin: 0 }}>{name}</Text>
        )}
        {!renaming && archived && (
          <Button
            size="sm"
            variant="ghost"
            disabled={archiveMutation.isPending}
            onClick={() => archiveMutation.mutate(false)}
          >
            <IconArrowBackUp size={14} aria-hidden />
            Bring back
          </Button>
        )}
        {!renaming && !archived && (
          <div style={{ display: 'flex', alignItems: 'center', gap: spacing.xs }}>
            <Button
              size="sm"
              variant="ghost"
              disabled={archiveMutation.isPending}
              onClick={startRenaming}
            >
              <IconPencil size={14} aria-hidden />
              Rename
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={archiveMutation.isPending}
              onClick={() => archiveMutation.mutate(true)}
            >
              <IconArchive size={14} aria-hidden />
              Archive
            </Button>
          </div>
        )}
      </div>
      {savedDynamic.parametersUnavailable ? (
        <Text style={secondaryText}>Values could not be loaded</Text>
      ) : (
        parameterLabels.length > 0 && (
          <Text style={secondaryText}>
            {parameterLabels.map((label, index) => (
              <span key={savedDynamic.parameters[index].name}>
                {index > 0 && ', '}
                <span>{label}</span>
              </span>
            ))}
          </Text>
        )
      )}
      {renameMutation.isError && (
        <Text role="alert" style={{ ...secondaryText, color: colors.error }}>
          Could not rename the dynamic. Try again.
        </Text>
      )}
      {archiveMutation.isError && (
        <Text role="alert" style={{ ...secondaryText, color: colors.error }}>
          {archiveMutation.variables
            ? 'Could not archive the dynamic. Try again.'
            : 'Could not bring the dynamic back. Try again.'}
        </Text>
      )}
    </li>
  );
}
