import { useEffect, useId, useRef, type KeyboardEvent } from 'react';
import { colors, spacing, typography } from '@/designTokens';
import type { BaselineMetricKey } from '@/libs/flagship/explore/baselineData';
import {
  chipLabel,
  themeMetrics,
  TOPICS,
  type ExploreMetric,
} from '@/libs/flagship/explore/exploreMetrics';

interface MeasurePickerProps {
  metric: ExploreMetric;
  onChange: (key: BaselineMetricKey) => void;
}

const FOCUS =
  'tw:focus-visible:outline-2 tw:focus-visible:outline-offset-2 tw:focus-visible:outline-primary-600';
/** One row that scrolls sideways where it is too long, with no scroll bar. */
const ROW = 'tw:flex tw:overflow-x-auto tw:[scrollbar-width:none] tw:[&::-webkit-scrollbar]:hidden';

/**
 * The arrow keys go along a row of tabs or of radios, and choose the one
 * they reach, as those roles do. Home and End go to the two ends.
 */
function onArrow(event: KeyboardEvent<HTMLElement>) {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
  if (step === undefined && event.key !== 'Home' && event.key !== 'End') {
    return;
  }
  const items = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button')];
  const at = items.indexOf(document.activeElement as HTMLButtonElement);
  if (at < 0) {
    return;
  }
  event.preventDefault();
  const next =
    event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? items.length - 1
        : (at + (step as number) + items.length) % items.length;
  items[next].focus();
  items[next].click();
}

/**
 * The measure picker under the headline: a row of topics and, under it,
 * the chosen topic's measures. Both rows are always in view, so one click
 * changes the measure. A topic opens on its first measure.
 */
export default function MeasurePicker({ metric, onChange }: MeasurePickerProps) {
  const id = useId();
  const chosen = useRef<HTMLButtonElement>(null);
  const topic = TOPICS.find(({ key }) => key === metric.theme) ?? TOPICS[0];

  // On a phone the rows scroll: the chosen measure comes into view.
  useEffect(() => {
    chosen.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [metric.key]);

  return (
    <div style={{ display: 'grid', gap: spacing.sm, marginTop: spacing.sm, minWidth: 0 }}>
      <div
        role="tablist"
        aria-label="Topic"
        tabIndex={-1}
        onKeyDown={onArrow}
        className={ROW}
        style={{ gap: spacing.lg, borderBottom: `1px solid ${colors.border.light}` }}
      >
        {TOPICS.map(({ key, label }) => {
          const active = key === topic.key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              id={`${id}-${key}`}
              aria-selected={active}
              aria-controls={`${id}-measures`}
              tabIndex={active ? 0 : -1}
              onClick={() => {
                if (!active) {
                  onChange(themeMetrics(key)[0].key);
                }
              }}
              className={`tw:shrink-0 tw:cursor-pointer tw:whitespace-nowrap tw:hover:text-primary-700 ${
                active ? 'tw:text-gray-900' : 'tw:text-text-secondary'
              } ${FOCUS}`}
              style={{
                padding: `6px 0`,
                border: 0,
                // The line under the chosen topic lies on the row's own line.
                borderBottom: `2px solid ${active ? colors.primary[600] : 'transparent'}`,
                marginBottom: -1,
                background: 'none',
                fontSize: typography.fontSize.sm,
                fontWeight: active ? typography.fontWeight.semibold : typography.fontWeight.medium,
              }}
            >
              {label}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id={`${id}-measures`} aria-labelledby={`${id}-${topic.key}`}>
        <div
          role="radiogroup"
          aria-label={`${topic.label} measures`}
          tabIndex={-1}
          onKeyDown={onArrow}
          className={`${ROW} tw:lg:flex-wrap`}
          // Room for the focus ring, which the scrolling row would cut.
          style={{ gap: 6, padding: 3, margin: -3 }}
        >
          {themeMetrics(topic.key).map((m) => {
            const active = m.key === metric.key;
            return (
              <button
                key={m.key}
                ref={active ? chosen : undefined}
                type="button"
                role="radio"
                aria-checked={active}
                tabIndex={active ? 0 : -1}
                onClick={() => {
                  if (!active) {
                    onChange(m.key);
                  }
                }}
                className={`tw:shrink-0 tw:cursor-pointer tw:whitespace-nowrap tw:hover:border-primary-500 ${
                  active ? 'tw:border-primary-600' : 'tw:border-border-light'
                } ${FOCUS}`}
                style={{
                  padding: '3px 10px',
                  borderRadius: 999,
                  borderWidth: 1,
                  borderStyle: 'solid',
                  background: active ? colors.primary[50] : `${colors.white}D9`,
                  fontSize: typography.fontSize.xs,
                  fontWeight: active
                    ? typography.fontWeight.semibold
                    : typography.fontWeight.medium,
                  color: active ? colors.primary[800] : colors.gray[700],
                }}
              >
                {chipLabel(m)}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
