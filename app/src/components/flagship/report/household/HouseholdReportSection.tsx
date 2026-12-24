import type { ReactNode } from 'react';
import { householdResultCardStyle } from '@/components/flagship/report/household/householdResultParts';

/**
 * A titled card of the household report page, such as its "Policy" and
 * "Model assumptions" sections: the card, named for assistive technology,
 * its heading, then its content.
 */
export default function HouseholdReportSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} style={{ ...householdResultCardStyle, minWidth: 0 }}>
      <h2 className="tw:text-2xl tw:font-bold tw:text-gray-900">{title}</h2>
      {children}
    </section>
  );
}
