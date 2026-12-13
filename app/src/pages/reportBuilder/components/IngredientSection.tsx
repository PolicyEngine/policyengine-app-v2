/**
 * IngredientSection - A section displaying policy, population, or dynamics options
 */

import {
  IconChartLine,
  IconFileDescription,
  IconFolder,
  IconHome,
  IconScale,
  IconSparkles,
  IconUsers,
} from '@tabler/icons-react';
import { IngredientErrorIcon } from '@/components/common/IngredientErrorIcon';
import { Group, Text } from '@/components/ui';
import { colors, spacing } from '@/designTokens';
import { unavailableIngredientDescription } from '@/utils/ingredientAvailability';
import { COUNTRY_CONFIG, FONT_SIZES, INGREDIENT_COLORS } from '../constants';
import { isCurrentLaw } from '../currentLaw';
import { styles } from '../styles';
import type { IngredientSectionProps } from '../types';
import { BrowseMoreChip, OptionChipSquare } from './chips';
import { CountryMapIcon } from './shared';

export function IngredientSection({
  type,
  currentId,
  currentPopulation: _currentPopulation,
  countryId = 'us',
  onQuickSelectPolicy,
  onSelectSavedPolicy,
  onEditPolicy: _onEditPolicy,
  onQuickSelectPopulation,
  onSelectRecentPopulation,
  onDeselectPopulation,
  onDeselectPolicy,
  onBrowseMore,
  isInherited,
  inheritedPopulationType: _inheritedPopulationType,
  inheritedPopulationLabel: _inheritedPopulationLabel,
  savedPolicies = [],
  recentPopulations = [],
  selectedErrorMessage,
}: IngredientSectionProps) {
  const countryConfig = COUNTRY_CONFIG[countryId] || COUNTRY_CONFIG.us;
  const colorConfig = INGREDIENT_COLORS[type];
  const IconComponent = {
    policy: IconScale,
    population: IconUsers,
    dynamics: IconChartLine,
  }[type];

  const typeLabels = {
    policy: 'Policy',
    population: 'Household(s)',
    dynamics: 'Dynamics',
  };

  const iconSize = 16;
  const isSelectedErrorVisible =
    (type === 'policy' && savedPolicies.slice(0, 3).some((item) => item.id === currentId)) ||
    (type === 'population' && recentPopulations.slice(0, 4).some((item) => item.id === currentId));

  return (
    <div
      style={{
        ...styles.ingredientSection,
        borderColor: colors.border.light,
        background: colors.white,
      }}
    >
      {/* Section header */}
      <div style={styles.ingredientSectionHeader}>
        <div
          style={{
            ...styles.ingredientSectionIcon,
            background: colorConfig.bg,
            border: `1px solid ${colors.border.light}`,
          }}
        >
          <IconComponent size={16} color={colorConfig.icon} stroke={2} />
        </div>
        <Text
          fw={600}
          c={colorConfig.icon}
          style={{ fontSize: FONT_SIZES.normal, userSelect: 'none' }}
        >
          {typeLabels[type]}
        </Text>
        {isInherited && <Text style={styles.inheritedBadge}>(inherited from baseline)</Text>}
        {selectedErrorMessage && !isSelectedErrorVisible && (
          <IngredientErrorIcon message={selectedErrorMessage} />
        )}
      </div>

      {/* Chips container */}
      <div style={styles.chipGridSquare}>
        {type === 'policy' && onQuickSelectPolicy && (
          <>
            {/* Current law - always first */}
            <OptionChipSquare
              icon={
                <IconScale
                  size={iconSize}
                  color={isCurrentLaw(currentId) ? colorConfig.icon : colors.gray[500]}
                />
              }
              label="Current law"
              description="No changes"
              isSelected={isCurrentLaw(currentId)}
              onClick={() => {
                if (isCurrentLaw(currentId) && onDeselectPolicy) {
                  onDeselectPolicy();
                } else {
                  onQuickSelectPolicy();
                }
              }}
              colorConfig={colorConfig}
            />
            {/* Saved policies - up to 3 shown (total 4 with Current law) */}
            {savedPolicies.slice(0, 3).map((policy) => (
              <OptionChipSquare
                key={policy.id}
                icon={
                  <IconFileDescription
                    size={iconSize}
                    color={currentId === policy.id ? colorConfig.icon : colors.gray[500]}
                  />
                }
                label={policy.label}
                description={
                  policy.isDisabled
                    ? unavailableIngredientDescription(policy.errorMessage)
                    : `${policy.paramCount} param${policy.paramCount !== 1 ? 's' : ''} changed`
                }
                isSelected={currentId === policy.id}
                onClick={() => {
                  if (currentId === policy.id && onDeselectPolicy) {
                    onDeselectPolicy();
                  } else {
                    onSelectSavedPolicy?.(policy.id, policy.label, policy.paramCount);
                  }
                }}
                colorConfig={colorConfig}
                isDisabled={policy.isDisabled}
                errorMessage={policy.errorMessage}
              />
            ))}
            {/* More options - always shown for searching/browsing all policies */}
            {onBrowseMore && (
              <BrowseMoreChip
                label="More options"
                description="View all your policies"
                onClick={onBrowseMore}
                variant="square"
                colorConfig={colorConfig}
              />
            )}
          </>
        )}

        {type === 'population' && onQuickSelectPopulation && (
          <>
            {/* Nationwide - always first */}
            <OptionChipSquare
              icon={
                <CountryMapIcon
                  countryId={countryId}
                  size={iconSize}
                  color={
                    currentId === countryConfig.geographyId ? colorConfig.icon : colors.gray[500]
                  }
                />
              }
              label={countryConfig.nationwideTitle}
              description={countryConfig.nationwideSubtitle}
              isSelected={currentId === countryConfig.geographyId}
              onClick={() => {
                if (currentId === countryConfig.geographyId && onDeselectPopulation) {
                  onDeselectPopulation();
                } else {
                  onQuickSelectPopulation('nationwide');
                }
              }}
              colorConfig={colorConfig}
            />
            {/* Recent populations - up to 4 shown */}
            {recentPopulations.slice(0, 4).map((pop) => (
              <OptionChipSquare
                key={pop.id}
                icon={
                  pop.type === 'household' ? (
                    <IconHome
                      size={iconSize}
                      color={currentId === pop.id ? colorConfig.icon : colors.gray[500]}
                    />
                  ) : (
                    <IconFolder
                      size={iconSize}
                      color={currentId === pop.id ? colorConfig.icon : colors.gray[500]}
                    />
                  )
                }
                label={pop.label}
                description={
                  pop.isDisabled
                    ? 'Failed to load'
                    : pop.type === 'household'
                      ? 'Household'
                      : 'Geography'
                }
                isSelected={currentId === pop.id}
                onClick={() => {
                  if (pop.isDisabled || !pop.population) {
                    return;
                  }
                  if (currentId === pop.id && onDeselectPopulation) {
                    onDeselectPopulation();
                  } else {
                    onSelectRecentPopulation?.(pop.population);
                  }
                }}
                colorConfig={colorConfig}
                isDisabled={pop.isDisabled}
                errorMessage={pop.errorMessage}
              />
            ))}
            {/* More options - always shown for searching/browsing all populations */}
            {onBrowseMore && (
              <BrowseMoreChip
                label="More options"
                description="Search all"
                onClick={onBrowseMore}
                variant="square"
                colorConfig={colorConfig}
              />
            )}
          </>
        )}

        {type === 'dynamics' && (
          <div
            style={{
              padding: spacing.md,
              background: colors.white,
              borderRadius: spacing.radius.container,
              border: `1px dashed ${colorConfig.border}`,
              gridColumn: '1 / -1',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Group gap="sm">
              <IconSparkles size={18} color={colorConfig.accent} />
              <Text c={colorConfig.icon} style={{ fontSize: FONT_SIZES.normal }}>
                Dynamics coming soon
              </Text>
            </Group>
          </div>
        )}
      </div>
    </div>
  );
}
