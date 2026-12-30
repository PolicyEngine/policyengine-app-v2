import { useEffect, useState } from 'react';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Text,
} from '@/components/ui';
import { typography } from '@/designTokens';
import type { Household } from '@/models/Household';
import {
  getSPMSelectionError,
  offersSPMGeographyChoice,
  type SPMModelMetadata,
} from '@/utils/spmSelection';
import SPMGeographyChoice from './SPMGeographyChoice';

const SECTION = 'advanced-features';

interface Props {
  household: Household;
  year: string;
  metadata?: SPMModelMetadata;
  onChange: (household: Household) => void;
  disabled?: boolean;
  isReadOnly?: boolean;
  className?: string;
}

/**
 * The builder's "Advanced features": settings most households leave as they
 * are, in a section that starts closed. It holds the SPM geography choice, so
 * it shows only where that choice does (a US household, once model
 * information has loaded). It opens by itself whenever the choice must be
 * made or corrected before calculating: at the start, or when a change (such
 * as another state, or the settings reset after a refused save) leaves it
 * unset or invalid.
 */
export default function HouseholdAdvancedFeatures({
  household,
  year,
  metadata,
  onChange,
  disabled,
  isReadOnly,
  className,
}: Props) {
  const offered = offersSPMGeographyChoice(household, metadata);
  const needsChoice = offered && getSPMSelectionError(household, year, metadata) !== null;
  const [open, setOpen] = useState(needsChoice);
  useEffect(() => {
    if (needsChoice) {
      setOpen(true);
    }
  }, [needsChoice]);

  if (!offered) {
    return null;
  }
  return (
    <Accordion
      type="single"
      collapsible
      value={open ? SECTION : ''}
      onValueChange={(value) => setOpen(value === SECTION)}
      className={className}
    >
      <AccordionItem value={SECTION} className="tw:border-b-0">
        <AccordionTrigger>
          <Text fw={typography.fontWeight.medium}>Advanced features</Text>
        </AccordionTrigger>
        <AccordionContent>
          <SPMGeographyChoice
            household={household}
            year={year}
            metadata={metadata}
            onChange={onChange}
            disabled={disabled}
            isReadOnly={isReadOnly}
          />
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
