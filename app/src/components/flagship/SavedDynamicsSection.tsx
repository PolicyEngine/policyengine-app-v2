import { useState, type FormEvent } from 'react';
import { IconPencil } from '@tabler/icons-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { SavedDynamicStore } from '@/api/savedDynamicStore';
import DeleteConfirmationDialog from '@/components/flagship/DeleteConfirmationDialog';
import { ErrorState, SkeletonLine, SkeletonRegion } from '@/components/flagship/states';
import { Button, Input, Text, Title } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useV3SavedWork } from '@/hooks/useFlagshipStores';
import { savedDynamicQueryKeys, useSavedDynamicStore } from '@/hooks/useSavedDynamicStore';
import { useV3ModelAssumptions } from '@/hooks/useV3ModelAssumptions';
import { UNTITLED_DYNAMIC } from '@/libs/flagship/draftLabels';
import type { SavedDynamic } from '@/types/ingredients/SavedDynamic';

/** The longest name `/v2/user-dynamics` keeps. */
const NAME_MAX_LENGTH = 255;

const secondaryText = {
  fontSize: typography.fontSize.sm,
  color: colors.text.secondary,
} as const;

/** What a saved dynamic is called: its name, or "Untitled dynamic" without one. */
function savedDynamicName(savedDynamic: SavedDynamic): string {
  return savedDynamic.label?.trim() || UNTITLED_DYNAMIC;
}

/**
 * The library's saved dynamics: each one's name and the dynamic
 * parameters it sets, with rename and delete. A report chooses one under
 * its "Model assumptions" button, not here. `query` is the page's search, which
 * matches names and parameter labels.
 */
export default function SavedDynamicsSection({ query }: { query: string }) {
  const countryId = useCurrentCountry();
  const { scope } = useV3SavedWork();
  const store = useSavedDynamicStore();
  const { catalog } = useV3ModelAssumptions();
  const queryClient = useQueryClient();

  const {
    data: savedDynamics,
    isPending,
    isError,
    refetch,
  } = useQuery({
    queryKey: savedDynamicQueryKeys.mine(scope, countryId),
    queryFn: () => store.findMine(countryId),
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: savedDynamicQueryKeys.all });

  // A label waits for the dynamic-parameter category; until then, the path.
  const parameterLabel = (path: string) => catalog.parameters[path]?.label || path;
  const searched = query.trim().toLowerCase();
  const visible = (savedDynamics ?? []).filter(
    (savedDynamic) =>
      !searched ||
      [
        savedDynamicName(savedDynamic),
        ...savedDynamic.parameters.map((parameter) => parameterLabel(parameter.name)),
      ].some((text) => text.toLowerCase().includes(searched))
  );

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
        under Model assumptions when you build or adjust a report.
      </Text>

      {isPending && (
        <SkeletonRegion
          label="Loading your dynamics"
          style={{ display: 'flex', flexDirection: 'column', gap: spacing.sm }}
        >
          <SkeletonLine width="40%" />
          <SkeletonLine width="60%" />
        </SkeletonRegion>
      )}
      {isError && (
        <ErrorState compact title="Could not load your dynamics" onRetry={() => refetch()} />
      )}
      {savedDynamics && savedDynamics.length === 0 && (
        <Text style={secondaryText}>No saved dynamics yet.</Text>
      )}
      {savedDynamics && savedDynamics.length > 0 && visible.length === 0 && (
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

/** One saved dynamic: its name and parameters, renamed in place or deleted after asking. */
function SavedDynamicEntry({
  savedDynamic,
  parameterLabels,
  store,
  onChanged,
}: {
  savedDynamic: SavedDynamic;
  parameterLabels: string[];
  store: SavedDynamicStore;
  /** Called once a rename or delete succeeded, to read the list again. */
  onChanged: () => unknown;
}) {
  const name = savedDynamicName(savedDynamic);
  const savedDynamicId = savedDynamic.id!;
  const [renaming, setRenaming] = useState(false);
  const [nameDraft, setNameDraft] = useState('');

  const renameMutation = useMutation({
    mutationFn: (label: string | null) => store.update(savedDynamicId, { label }),
    onSuccess: () => {
      setRenaming(false);
      onChanged();
    },
  });
  const deleteMutation = useMutation({
    mutationFn: () => store.delete(savedDynamicId),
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
              maxLength={NAME_MAX_LENGTH}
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
        {!renaming && (
          <div style={{ display: 'flex', alignItems: 'center', gap: spacing.xs }}>
            <Button
              size="sm"
              variant="ghost"
              disabled={deleteMutation.isPending}
              onClick={startRenaming}
            >
              <IconPencil size={14} aria-hidden />
              Rename
            </Button>
            <DeleteConfirmationDialog
              compact
              name={name}
              description="This removes the saved dynamic for good. Reports already run with its values keep them."
              confirmLabel="Delete dynamic"
              disabled={deleteMutation.isPending}
              onConfirm={() => deleteMutation.mutate()}
            />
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
      {deleteMutation.isError && (
        <Text role="alert" style={{ ...secondaryText, color: colors.error }}>
          Could not delete the dynamic. Try again.
        </Text>
      )}
    </li>
  );
}
