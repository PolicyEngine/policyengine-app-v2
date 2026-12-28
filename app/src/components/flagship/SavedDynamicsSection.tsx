import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RenameIngredientModal } from '@/components/common/RenameIngredientModal';
import SavedItemRow, { SavedItemList } from '@/components/flagship/SavedItemRow';
import { ErrorState } from '@/components/flagship/states';
import { Text, Title } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useV3SavedWork } from '@/hooks/useFlagshipStores';
import { savedDynamicQueryKeys, useSavedDynamicStore } from '@/hooks/useSavedDynamicStore';
import { useV3ModelAssumptions } from '@/hooks/useV3ModelAssumptions';
import { savedDynamicName } from '@/libs/flagship/draftLabels';
import { MAX_STORE_NAME_LENGTH } from '@/libs/flagship/storeText';
import type { SavedDynamic } from '@/types/ingredients/SavedDynamic';

const secondaryText = {
  fontSize: typography.fontSize.sm,
  color: colors.text.secondary,
} as const;

/**
 * The library's saved dynamics: each one's name and the dynamic
 * parameters it sets, in the row every saved item has, renamed in the
 * dialog every saved item uses, and archived after asking. Build's model assumptions
 * panel loads one ("Load saved"), not here. `query` is the page's search, which
 * matches names and parameter labels.
 *
 * An archived one is listed nowhere. Drawn only once the list holds a saved
 * dynamic that isn't archived: nothing while it loads or when there are
 * none. A list that could not be read still shows, with its way to try again.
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

  const [renaming, setRenaming] = useState<SavedDynamic | null>(null);
  // The dynamic the last archive was tried on, which its failure names.
  const [archiving, setArchiving] = useState<SavedDynamic | null>(null);
  const renameMutation = useMutation({
    mutationFn: ({ savedDynamicId, label }: { savedDynamicId: string; label: string }) =>
      store.update(savedDynamicId, { label }),
    onSuccess: (_result, { savedDynamicId }) => {
      // Another dynamic's rename may have opened since: it stays open.
      setRenaming((current) => (current?.id === savedDynamicId ? null : current));
      refresh();
    },
  });
  // Archived, a dynamic is listed nowhere, as if it had never been saved.
  const archiveMutation = useMutation({
    mutationFn: (savedDynamicId: string) => store.update(savedDynamicId, { archived: true }),
    onSuccess: () => refresh(),
  });
  const openRename = (savedDynamic: SavedDynamic) => {
    // An earlier rename's failure belongs to the dynamic it was tried on.
    renameMutation.reset();
    setRenaming(savedDynamic);
  };
  const archive = (savedDynamic: SavedDynamic) => {
    setArchiving(savedDynamic);
    archiveMutation.mutate(savedDynamic.id!);
  };

  // A label waits for the dynamic-parameter category; until then, the path.
  const parameterLabel = (path: string) => catalog.parameters[path]?.label || path;
  const searched = query.trim().toLowerCase();
  const listed = (savedDynamics ?? []).filter((savedDynamic) => !savedDynamic.archived);
  const visible = listed.filter(
    (savedDynamic) =>
      !searched ||
      [
        savedDynamicName(savedDynamic),
        ...savedDynamic.parameters.map((parameter) => parameterLabel(parameter.name)),
      ].some((text) => text.toLowerCase().includes(searched))
  );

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
        <SavedItemList
          removalFailure={
            archiveMutation.isError && archiving
              ? { kind: 'archive', name: savedDynamicName(archiving) }
              : null
          }
        >
          {visible.map((savedDynamic) => (
            <SavedItemRow
              key={savedDynamic.id}
              name={savedDynamicName(savedDynamic)}
              description={
                savedDynamic.parametersUnavailable
                  ? 'Values could not be loaded'
                  : savedDynamic.parameters.map((parameter, index) => (
                      <span key={parameter.name}>
                        {index > 0 && ', '}
                        <span>{parameterLabel(parameter.name)}</span>
                      </span>
                    ))
              }
              onRename={() => openRename(savedDynamic)}
              removal={{
                kind: 'archive',
                ingredient: 'dynamic',
                onConfirm: () => archive(savedDynamic),
              }}
              busy={archiveMutation.isPending}
            />
          ))}
        </SavedItemList>
      )}
      <RenameIngredientModal
        opened={!!renaming}
        onClose={() => setRenaming(null)}
        currentLabel={renaming?.label ?? ''}
        ingredientType="dynamic"
        maxLength={MAX_STORE_NAME_LENGTH}
        isLoading={renameMutation.isPending}
        submissionError={renameMutation.error?.message ?? null}
        onRename={(label) => {
          if (renaming?.id) {
            renameMutation.mutate({ savedDynamicId: renaming.id, label });
          }
        }}
      />
    </section>
  );
}
