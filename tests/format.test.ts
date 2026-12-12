import { describe, expect, it } from 'vitest';
import { formatDuration, formatNumber, suffixForTier } from '../src/core/format';

describe('formatNumber', () => {
  it('shows whole numbers below 1,000 (rounded down)', () => {
    expect(formatNumber(0)).toBe('0');
    expect(formatNumber(7)).toBe('7');
    expect(formatNumber(999.99)).toBe('999');
  });

  it('can show decimals below 1,000 for rates', () => {
    expect(formatNumber(1.6667, 1)).toBe('1.6');
    expect(formatNumber(2, 1)).toBe('2');
  });

  it('uses K, M, B, T with ~3 significant digits, rounded down', () => {
    expect(formatNumber(1000)).toBe('1K');
    expect(formatNumber(1234)).toBe('1.23K');
    expect(formatNumber(1150)).toBe('1.15K'); // float trap: 1.15 * 100
    expect(formatNumber(12345)).toBe('12.3K');
    expect(formatNumber(123456)).toBe('123K');
    expect(formatNumber(999999)).toBe('999K'); // never shows 1M before you have it
    expect(formatNumber(1e6)).toBe('1M');
    expect(formatNumber(3.4e6)).toBe('3.4M');
    expect(formatNumber(5.6e9)).toBe('5.6B');
    expect(formatNumber(7.8e12)).toBe('7.8T');
  });

  it('continues with aa, ab, … after T', () => {
    expect(formatNumber(1e15)).toBe('1aa');
    expect(formatNumber(2.5e18)).toBe('2.5ab');
    expect(suffixForTier(5)).toBe('aa');
    expect(suffixForTier(30)).toBe('az');
    expect(suffixForTier(31)).toBe('ba');
  });

  it('handles exact powers of 1000 and odd values', () => {
    for (let tier = 1; tier < 20; tier++) {
      expect(formatNumber(1000 ** tier)).toBe('1' + suffixForTier(tier));
    }
    expect(formatNumber(-1234)).toBe('-1.23K');
    expect(formatNumber(NaN)).toBe('0');
    expect(formatNumber(Infinity)).toBe('∞');
  });
});

describe('formatDuration', () => {
  it('formats seconds, minutes, hours and days', () => {
    expect(formatDuration(0)).toBe('0s');
    expect(formatDuration(45.9)).toBe('45s');
    expect(formatDuration(185)).toBe('3m 05s');
    expect(formatDuration(3720)).toBe('1h 02m');
    expect(formatDuration(2 * 86400 + 3 * 3600)).toBe('2d 03h');
    expect(formatDuration(-5)).toBe('0s');
  });
});
