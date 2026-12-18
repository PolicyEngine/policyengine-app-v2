import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen } from '@test-utils';
import postcss from 'postcss';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { OVERVIEW_SECTION, ReportTabList } from '@/components/flagship/report/ReportTabs';
import {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  Checkbox,
  DatePicker,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  RadioGroup,
  RadioGroupItem,
  Select,
  SelectTrigger,
  SelectValue,
  Switch,
  Tabs,
} from '@/components/ui';

/** app.css, which the app's global stylesheet imports for every page. */
const APP_STYLESHEET = readFileSync(resolve(__dirname, '../../app.css'), 'utf8');

/** A tab after the Overview, as an economy report has. */
const BUDGET_SECTION = { id: 'budgetary-impact', label: 'Budgetary impact' };

/**
 * The rules in app.css's base layer that set the pointer cursor, as CSS
 * text. jsdom doesn't read cascade layers, so each rule is taken out of
 * its layer to be applied on its own.
 */
function basePointerCursorRules(): string {
  const rules: string[] = [];
  postcss.parse(APP_STYLESHEET).walkAtRules('layer', (layer) => {
    if (layer.params !== 'base') {
      return;
    }
    layer.walkRules((rule) => {
      const setsPointer = rule.nodes.some(
        (node) => node.type === 'decl' && node.prop === 'cursor' && node.value === 'pointer'
      );
      if (setsPointer) {
        rules.push(rule.toString());
      }
    });
  });
  return rules.join('\n');
}

function cursorOf(element: Element): string {
  return window.getComputedStyle(element).cursor;
}

describe('app stylesheet', () => {
  let pointerCursorStyle: HTMLStyleElement;

  beforeAll(() => {
    pointerCursorStyle = document.createElement('style');
    pointerCursorStyle.textContent = basePointerCursorRules();
    document.head.appendChild(pointerCursorStyle);
  });

  afterAll(() => {
    pointerCursorStyle.remove();
  });

  test("given a report's tabs then each shows the pointer cursor", () => {
    // Given
    render(
      <Tabs value={OVERVIEW_SECTION.id}>
        <ReportTabList sections={[OVERVIEW_SECTION, BUDGET_SECTION]} onTabFocus={vi.fn()} />
      </Tabs>
    );

    // Then
    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(2);
    for (const tab of tabs) {
      expect(cursorOf(tab)).toBe('pointer');
    }
  });

  test('given the shared switch, checkbox, radio button, accordion and date picker then each shows the pointer cursor', () => {
    // Given
    render(
      <>
        <Switch aria-label="Show changes only" />
        <Checkbox aria-label="Include children" />
        <RadioGroup aria-label="Filing status" defaultValue="single">
          <RadioGroupItem value="single" aria-label="Single" />
        </RadioGroup>
        <Accordion type="single" collapsible>
          <AccordionItem value="details">
            <AccordionTrigger>Details</AccordionTrigger>
          </AccordionItem>
        </Accordion>
        <DatePicker value={null} onChange={vi.fn()} placeholder="Start date" />
      </>
    );

    // Then
    for (const control of [
      screen.getByRole('switch', { name: 'Show changes only' }),
      screen.getByRole('checkbox', { name: 'Include children' }),
      screen.getByRole('radio', { name: 'Single' }),
      screen.getByRole('button', { name: 'Details' }),
      screen.getByRole('button', { name: 'Start date' }),
    ]) {
      expect(cursorOf(control)).toBe('pointer');
    }
  });

  test('given a drop-down list, native or shared, then the control that opens it shows the pointer cursor', () => {
    // Given
    render(
      <>
        <select aria-label="Year">
          <option value="2026">2026</option>
        </select>
        <Select>
          <SelectTrigger aria-label="Country">
            <SelectValue placeholder="Choose a country" />
          </SelectTrigger>
        </Select>
      </>
    );

    // Then
    expect(cursorOf(screen.getByRole('combobox', { name: 'Year' }))).toBe('pointer');
    expect(cursorOf(screen.getByRole('combobox', { name: 'Country' }))).toBe('pointer');
  });

  test('given an element with the button role then it shows the pointer cursor', () => {
    // Given
    render(
      <div role="button" tabIndex={0}>
        Open chart
      </div>
    );

    // Then
    expect(cursorOf(screen.getByRole('button', { name: 'Open chart' }))).toBe('pointer');
  });

  test('given a disabled button, drop-down list or button-role element then the rule leaves its cursor as it was', () => {
    // Given
    render(
      <>
        <button type="button" disabled>
          Calculate
        </button>
        <select aria-label="Year" disabled>
          <option value="2026">2026</option>
        </select>
        <div role="button" aria-disabled="true" tabIndex={-1}>
          Open chart
        </div>
      </>
    );

    // Then
    expect(cursorOf(screen.getByRole('button', { name: 'Calculate' }))).not.toBe('pointer');
    expect(cursorOf(screen.getByRole('combobox', { name: 'Year' }))).not.toBe('pointer');
    expect(cursorOf(screen.getByRole('button', { name: 'Open chart' }))).not.toBe('pointer');
  });

  test("given a menu's items or a drop-down list's options then the rule leaves their cursor as it was", () => {
    // Given
    render(
      <>
        <DropdownMenu open modal={false}>
          <DropdownMenuTrigger>Report actions</DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem>Share</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <select aria-label="Year">
          <option value="2026">2026</option>
        </select>
      </>
    );

    // Then
    expect(cursorOf(screen.getByRole('menuitem', { name: 'Share' }))).not.toBe('pointer');
    expect(cursorOf(screen.getByRole('option', { name: '2026' }))).not.toBe('pointer');
  });
});
