import { describe, expect, it } from 'vitest';
import { STATE_NAMES } from '@/api/billFeed';
import { STATE_SESSIONS } from '@/data/stateSessions';
import { isIsoDate } from '@/libs/flagship/stateSessions';

const label = (session: { state: string; year: number }) => `${session.state} ${session.year}`;

describe('STATE_SESSIONS', () => {
  it.each(STATE_SESSIONS.map((session) => [label(session), session] as const))(
    '%s has valid dates in order, a name and sources',
    (_, session) => {
      expect(Object.hasOwn(STATE_NAMES, session.state)).toBe(true);
      expect(session.name.trim()).not.toBe('');
      for (const date of [session.start, session.end]) {
        expect(date === null || isIsoDate(date)).toBe(true);
      }
      if (session.start && session.end) {
        expect(session.start <= session.end).toBe(true);
      }
      if (session.endBasis === 'no_session') {
        expect([session.start, session.end]).toEqual([null, null]);
      }
      expect(session.sources.length).toBeGreaterThan(0);
      for (const source of session.sources) {
        expect(source).toMatch(/^https:\/\//);
      }
    }
  );

  it('has one record per state and year', () => {
    const keys = STATE_SESSIONS.map(label);
    expect(new Set(keys).size).toBe(keys.length);
  });

  // enabled when the sourced calendar lands
  it.skip('has a 2027 record for every state and DC', () => {
    const covered = new Set(
      STATE_SESSIONS.filter((session) => session.year === 2027).map((session) => session.state)
    );
    expect(Object.keys(STATE_NAMES).filter((code) => !covered.has(code))).toEqual([]);
  });
});
