/**
 * HouseholdBuilderView - Standalone household builder pathway view
 */

import { useCallback, useEffect, useState } from 'react';
import { IconHome } from '@tabler/icons-react';
import { useSelector } from 'react-redux';
import PathwayView from '@/components/common/PathwayView';
import HouseholdSaveError from '@/components/household/HouseholdSaveError';
import { Group, Spinner, Stack, Text } from '@/components/ui';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { colors, spacing } from '@/designTokens';
import { useCreateHousehold } from '@/hooks/useCreateHousehold';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useReportYear } from '@/hooks/useReportYear';
import { getBasicInputFields } from '@/libs/metadataUtils';
import { Household as HouseholdModel } from '@/models/Household';
import { EditableLabel } from '@/pages/reportBuilder/components/EditableLabel';
import { FONT_SIZES, INGREDIENT_COLORS } from '@/pages/reportBuilder/constants';
import { HouseholdCreationContent } from '@/pages/reportBuilder/modals/population';
import { RootState } from '@/store';
import { PopulationStateProps } from '@/types/pathwayState';
import { withSupportedBuilderClaimantRoles } from '@/utils/builderClaimantRoles';
import { HouseholdValidation } from '@/utils/HouseholdValidation';
import { getModelMetadataError } from '@/utils/spmSelection';

interface HouseholdBuilderViewProps {
  population: PopulationStateProps;
  countryId: string;
  onSubmitSuccess: (householdId: string, household: HouseholdModel) => void;
  onBack?: () => void;
}

function buildViewHeader(
  householdLabel: string | null,
  setHouseholdLabel: (label: string) => void,
  memberCount: number
) {
  const colorConfig = INGREDIENT_COLORS.population;

  return (
    <div
      style={{
        padding: spacing.md,
        borderRadius: spacing.radius.feature,
        border: `1px solid ${colors.border.light}`,
        background: colors.white,
      }}
    >
      <Group justify="space-between" align="center" wrap="nowrap" style={{ width: '100%' }}>
        <Group gap="md" align="center" wrap="nowrap" style={{ minWidth: 0, flex: 1 }}>
          <div
            style={{
              width: 32,
              height: 32,
              borderRadius: spacing.radius.container,
              background: `linear-gradient(135deg, ${colorConfig.bg} 0%, ${colors.white} 100%)`,
              border: `1px solid ${colorConfig.border}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <IconHome size={18} color={colorConfig.icon} />
          </div>
          <EditableLabel
            value={householdLabel ?? ''}
            onChange={setHouseholdLabel}
            placeholder="Enter household name..."
            emptyStateText="Click to name your household..."
            fitContentWhileEditing
            controlOutsideField
            showFieldWhenEmptyOrEditing
            fieldStyle={{
              background: colors.gray[100],
              borderBottom: `1px solid ${colors.border.light}`,
              padding: `${spacing.xs} ${spacing.sm}`,
            }}
          />
        </Group>
        <Group gap="xs" align="center" wrap="nowrap" style={{ flexShrink: 0 }}>
          {memberCount > 0 && (
            <div
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: colors.primary[500],
              }}
            />
          )}
          <Text style={{ fontSize: FONT_SIZES.small, color: colors.gray[600] }}>
            {memberCount > 0
              ? `${memberCount} household member${memberCount !== 1 ? 's' : ''}`
              : 'No household members yet'}
          </Text>
        </Group>
      </Group>
    </div>
  );
}

export default function HouseholdBuilderView(props: HouseholdBuilderViewProps) {
  const reportYear = useReportYear();
  const { onBack } = props;

  // Error boundary: Show error if no report year available
  if (!reportYear) {
    return (
      <PathwayView
        title="Create household"
        content={
          <Stack align="center" gap="md" className="tw:p-xl">
            <p className="tw:text-red-600 tw:font-semibold">Configuration error</p>
            <p className="tw:text-gray-500 tw:text-center">
              No report year available. Please return to the report creation page and select a year
              before creating a household.
            </p>
          </Stack>
        }
        buttonPreset="cancel-only"
        cancelAction={{
          onClick: onBack,
        }}
      />
    );
  }

  return <HouseholdBuilderForYear {...props} reportYear={reportYear} />;
}

function HouseholdBuilderForYear({
  population,
  onSubmitSuccess,
  onBack,
  reportYear,
}: HouseholdBuilderViewProps & { reportYear: string }) {
  const currentCountryId = useCurrentCountry();
  const basicInputFields = useSelector(getBasicInputFields);
  const metadata = useSelector((state: RootState) => state.metadata);
  const { loading } = metadata;
  const basicNonPersonFields = Object.entries(basicInputFields)
    .filter(([key]) => key !== 'person')
    .flatMap(([, fields]) => fields);

  // Initialize household with "you" if none exists
  const [household, setLocalHousehold] = useState<HouseholdModel>(() => {
    if (population?.household) {
      return population.household.withLabel(population.label ?? population.household.label ?? null);
    }

    return HouseholdModel.starter(currentCountryId, reportYear);
  });
  const { createHousehold, isPending } = useCreateHousehold(household.label || undefined);
  const [validation, setValidation] = useState<ReturnType<
    typeof HouseholdValidation.isReadyForSimulation
  > | null>(null);
  const [showUnnamedWarning, setShowUnnamedWarning] = useState(false);
  const [saveError, setSaveError] = useState<Error | null>(null);

  const composition = household.deriveBuilderComposition(reportYear);
  const maritalStatus = composition.maritalStatus;
  const numChildren = composition.numChildren;
  const validationMessage = validation?.errors[0]?.message ?? null;

  useEffect(() => {
    setValidation(null);
    const timeoutId = setTimeout(() => {
      setValidation(
        HouseholdValidation.isReadyForSimulation(household, currentCountryId, reportYear, metadata)
      );
    }, 400);

    return () => clearTimeout(timeoutId);
  }, [currentCountryId, household, reportYear, metadata]);

  // Handler for marital status change - directly modifies household
  const handleMaritalStatusChange = (newStatus: 'single' | 'married') => {
    setValidation(null);
    setLocalHousehold(household.withBuilderMaritalStatus(reportYear, newStatus));
  };

  // Handler for number of children change - directly modifies household
  const handleNumChildrenChange = (newCount: number) => {
    setValidation(null);
    setLocalHousehold(household.withBuilderChildCount(reportYear, newCount));
  };

  const handleHouseholdLabelChange = (label: string) => {
    setLocalHousehold((prev) => prev.withLabel(label.trim() ? label : null));
  };

  const handleSubmit = useCallback(async () => {
    // Validate household
    const validation = HouseholdValidation.isReadyForSimulation(
      household,
      currentCountryId,
      reportYear,
      metadata
    );
    setValidation(validation);
    if (!validation.isValid) {
      return;
    }

    setSaveError(null);
    try {
      // Building the payload can throw (for example, a geography id that names no code).
      // Show that as a save error too.
      const householdToSave = withSupportedBuilderClaimantRoles(household, metadata, reportYear);
      const payload = householdToSave.toV1CreationPayload();
      const result = await createHousehold(payload);

      const householdId = result.result.household_id;
      onSubmitSuccess(householdId, householdToSave.withId(householdId));
    } catch (err) {
      setSaveError(err instanceof Error ? err : new Error('Unable to save household.'));
    }
  }, [createHousehold, currentCountryId, household, onSubmitSuccess, reportYear, metadata]);

  const requestSubmit = useCallback(() => {
    if (!household.label?.trim()) {
      setShowUnnamedWarning(true);
      return;
    }

    void handleSubmit();
  }, [handleSubmit, household.label]);

  const canProceed =
    (validation?.isValid ?? false) && !getModelMetadataError(currentCountryId, metadata);
  const viewTitle = population?.household ? 'Edit household' : 'Create household';
  const primaryActionLabel = population?.household ? 'Save household' : 'Create household';

  const primaryAction = {
    label: primaryActionLabel,
    onClick: requestSubmit,
    isLoading: isPending,
    isDisabled: !canProceed,
  };

  const content = (
    <Stack gap="lg" className="tw:relative">
      {(loading || isPending) && (
        <div className="tw:absolute tw:inset-0 tw:bg-white/80 tw:flex tw:items-center tw:justify-center tw:z-50">
          <Spinner />
        </div>
      )}

      {buildViewHeader(
        household.label ?? '',
        handleHouseholdLabelChange,
        composition.people.length
      )}

      <HouseholdSaveError
        error={saveError}
        onResetSPM={() => {
          setLocalHousehold(household.withSPM(undefined));
          setValidation(null);
          setSaveError(null);
        }}
      />

      <HouseholdCreationContent
        householdDraft={household}
        metadata={metadata}
        reportYear={reportYear}
        maritalStatus={maritalStatus}
        numChildren={numChildren}
        basicPersonFields={basicInputFields.person || []}
        basicNonPersonFields={basicNonPersonFields}
        isCreating={loading || isPending}
        validationMessage={validationMessage}
        onChange={setLocalHousehold}
        onMaritalStatusChange={handleMaritalStatusChange}
        onNumChildrenChange={handleNumChildrenChange}
      />
    </Stack>
  );

  return (
    <>
      <PathwayView
        title={viewTitle}
        content={content}
        primaryAction={primaryAction}
        backAction={onBack ? { onClick: onBack } : undefined}
      />

      <Dialog open={showUnnamedWarning} onOpenChange={setShowUnnamedWarning}>
        <DialogContent>
          <DialogTitle>Unnamed household</DialogTitle>
          <DialogDescription className="tw:sr-only">
            Confirm saving a household without a name
          </DialogDescription>
          <Stack gap="md">
            <Text size="sm">
              This household has no name. Are you sure you want to save it without a name?
            </Text>
            <Group justify="end" gap="sm">
              <Button variant="outline" onClick={() => setShowUnnamedWarning(false)}>
                Cancel
              </Button>
              <Button
                onClick={() => {
                  setShowUnnamedWarning(false);
                  void handleSubmit();
                }}
              >
                Save anyway
              </Button>
            </Group>
          </Stack>
        </DialogContent>
      </Dialog>
    </>
  );
}
