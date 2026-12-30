import { render, screen } from '@test-utils';
import { describe, expect, test } from 'vitest';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui';

describe('Accordion', () => {
  test('given a section heading then its arrow follows the heading, not the far end of the row', () => {
    // Given
    render(
      <Accordion type="single" collapsible>
        <AccordionItem value="section">
          <AccordionTrigger>Individuals</AccordionTrigger>
          <AccordionContent>Contents</AccordionContent>
        </AccordionItem>
      </Accordion>
    );

    // Then
    const trigger = screen.getByRole('button', { name: 'Individuals' });
    expect(trigger).toHaveClass('tw:justify-start', 'tw:gap-2');
    expect(trigger).not.toHaveClass('tw:justify-between');
    expect(trigger.lastElementChild?.tagName.toLowerCase()).toBe('svg');
  });
});
