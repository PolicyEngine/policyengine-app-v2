import { GroupEntity } from '@/utils/householdIndividuals';
import EntityInstanceDisplay from './EntityInstanceDisplay';

interface GroupEntityDisplayProps {
  baselineEntity?: GroupEntity;
  reformEntity?: GroupEntity;
  baselineLabel: string;
  reformLabel: string;
  isSameHousehold: boolean;
  /**
   * The level of the entity type's heading: 3 under the app's "Population
   * information", 4 under a published report's card title. Default 3.
   */
  headingLevel?: 3 | 4;
}

/**
 * GroupEntityDisplay - Displays a single group entity type with all its instances
 *
 * Shows the entity type header (e.g., "Your household", "Your tax unit")
 * and renders all instances of that entity type.
 */
export default function GroupEntityDisplay({
  baselineEntity,
  reformEntity,
  baselineLabel,
  reformLabel,
  isSameHousehold,
  headingLevel = 3,
}: GroupEntityDisplayProps) {
  const EntityTypeHeading = `h${headingLevel}` as const;
  // Get the entity type name (e.g., "Your household", "Your tax unit")
  const entityTypeName = baselineEntity?.entityTypeName || reformEntity?.entityTypeName || '';
  const entityType = baselineEntity?.entityType || reformEntity?.entityType || '';

  // Get all instances (merging by ID)
  const allInstanceIds = new Set<string>();
  baselineEntity?.instances.forEach((inst) => allInstanceIds.add(inst.id));
  reformEntity?.instances.forEach((inst) => allInstanceIds.add(inst.id));
  const sortedInstanceIds = Array.from(allInstanceIds).sort();

  // Determine if we need to show instance headers (when there are multiple instances)
  const showInstanceHeaders = sortedInstanceIds.length > 1;

  return (
    <div className="tw:mt-3xl">
      {/* Entity type header (e.g., "Your household") */}
      <EntityTypeHeading className="tw:text-xl tw:font-bold tw:text-gray-900 tw:mb-lg">
        {entityTypeName}
      </EntityTypeHeading>

      {sortedInstanceIds.map((instanceId) => {
        // Find this instance in baseline and reform
        const baselineInstance = baselineEntity?.instances.find((inst) => inst.id === instanceId);
        const reformInstance = reformEntity?.instances.find((inst) => inst.id === instanceId);

        return (
          <EntityInstanceDisplay
            key={instanceId}
            baselineInstance={baselineInstance}
            reformInstance={reformInstance}
            entityType={entityType}
            showInstanceHeader={showInstanceHeaders}
            baselineLabel={baselineLabel}
            reformLabel={reformLabel}
            isSameHousehold={isSameHousehold}
            headingLevel={headingLevel === 3 ? 4 : 5}
          />
        );
      })}
    </div>
  );
}
