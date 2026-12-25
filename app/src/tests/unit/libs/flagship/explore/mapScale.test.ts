import { describe, expect, test } from 'vitest';
import { colors } from '@/designTokens';
import { mapColor, mapScale } from '@/libs/flagship/explore/mapScale';

describe('mapScale', () => {
  test('given values then the lowest sits at 0 and the highest at 1', () => {
    const scale = mapScale([0.05, 0.1, 0.15]);

    expect(scale.position(0.05)).toBe(0);
    expect(scale.position(0.1)).toBeCloseTo(0.5);
    expect(scale.position(0.15)).toBe(1);
  });

  test('given one extreme value among many then it does not flatten the others', () => {
    const values = [...Array.from({ length: 99 }, (_, i) => 0.1 + i * 0.001), 5];
    const scale = mapScale(values);

    expect(scale.high).toBeLessThan(1);
    expect(scale.position(5)).toBe(1);
    expect(scale.position(0.15)).toBeGreaterThan(0.4);
  });

  test('given equal values then every one sits in the middle', () => {
    expect(mapScale([0.2, 0.2]).position(0.2)).toBe(0.5);
  });

  test('given no values then the scale still answers', () => {
    expect(mapScale([]).position(1)).toBe(0.5);
  });
});

describe('mapColor', () => {
  test('given the ends of the scale then it gives a light teal and a dark teal', () => {
    expect(mapColor(0)).toBe(colors.primary[100].toLowerCase());
    expect(mapColor(1)).toBe(colors.primary[700].toLowerCase());
  });

  test('given a position past an end then it stays at that end', () => {
    expect(mapColor(-1)).toBe(mapColor(0));
    expect(mapColor(2)).toBe(mapColor(1));
  });
});
