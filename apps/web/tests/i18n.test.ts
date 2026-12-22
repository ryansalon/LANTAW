import { translateSlopeSteepness } from '@lantaw/core';
import { describe, expect, it } from 'vitest';
import { getUiCopy, UI_COPY } from '../src/lib/uiCopy';

function collectLeaves(obj: unknown, prefix = ''): Map<string, unknown> {
  const result = new Map<string, unknown>();
  if (obj === null || typeof obj !== 'object') {
    result.set(prefix, obj);
    return result;
  }
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value !== null && typeof value === 'object') {
      for (const [childKey, childVal] of collectLeaves(value, path)) {
        result.set(childKey, childVal);
      }
    } else {
      result.set(path, value);
    }
  }
  return result;
}

describe('i18n UI copy dictionary', () => {
  it('defines matching non-empty string keys in both en and ceb', () => {
    const enLeaves = collectLeaves(UI_COPY.en);
    const cebLeaves = collectLeaves(UI_COPY.ceb);

    expect(enLeaves.size).toBeGreaterThan(0);
    expect([...cebLeaves.keys()].sort()).toEqual([...enLeaves.keys()].sort());

    for (const [key, val] of enLeaves) {
      expect(typeof val, `en.${key} should be string`).toBe('string');
      expect((val as string).trim().length, `en.${key} should be non-empty`).toBeGreaterThan(0);
    }

    for (const [key, val] of cebLeaves) {
      expect(typeof val, `ceb.${key} should be string`).toBe('string');
      expect((val as string).trim().length, `ceb.${key} should be non-empty`).toBeGreaterThan(0);
    }
  });

  it('defaults getUiCopy to en and returns ceb when requested', () => {
    expect(getUiCopy()).toBe(UI_COPY.en);
    expect(getUiCopy('en')).toBe(UI_COPY.en);
    expect(getUiCopy('ceb')).toBe(UI_COPY.ceb);
    expect(UI_COPY.ceb.info.translationNote).toMatch(/MDRRMO|komunidad|community/i);
  });
});

describe('translateSlopeSteepness via @lantaw/core', () => {
  it('maps null/non-finite and all steepness bands cleanly in en and ceb', () => {
    const cases = [
      { input: null, band: 'unknown', en: 'N/A', ceb: 'Walay datos' },
      { input: Number.NaN, band: 'unknown', en: 'N/A', ceb: 'Walay datos' },
      { input: Number.POSITIVE_INFINITY, band: 'unknown', en: 'N/A', ceb: 'Walay datos' },
      { input: 0, band: 'gentle', en: 'Gentle', ceb: 'Patag o Hinay nga Bakilid' },
      { input: 7.9, band: 'gentle', en: 'Gentle', ceb: 'Patag o Hinay nga Bakilid' },
      { input: 8, band: 'moderate', en: 'Moderate', ceb: 'Kasarangan nga Bakilid' },
      { input: 17.9, band: 'moderate', en: 'Moderate', ceb: 'Kasarangan nga Bakilid' },
      { input: 18, band: 'steep', en: 'Steep', ceb: 'Bakilid' },
      { input: 29.9, band: 'steep', en: 'Steep', ceb: 'Bakilid' },
      { input: 30, band: 'very_steep', en: 'Very Steep', ceb: 'Grabe ka Bakilid' },
      { input: 45, band: 'very_steep', en: 'Very Steep', ceb: 'Grabe ka Bakilid' },
    ] as const;

    for (const row of cases) {
      expect(translateSlopeSteepness(row.input)).toEqual({ band: row.band, label: row.en });
      expect(translateSlopeSteepness(row.input, 'en')).toEqual({ band: row.band, label: row.en });
      expect(translateSlopeSteepness(row.input, 'ceb')).toEqual({ band: row.band, label: row.ceb });
    }
  });
});
