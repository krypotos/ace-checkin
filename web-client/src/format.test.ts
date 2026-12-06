import { describe, expect, it } from 'vitest';
import { formatEuro, formatTime, parseServerDate } from './format';

describe('format', () => {
  it('treats naive server timestamps as UTC', () => {
    expect(parseServerDate('2026-12-06T10:00:00').toISOString()).toBe('2026-12-06T10:00:00.000Z');
    expect(parseServerDate('2026-12-06T10:00:00.123456').toISOString()).toBe(
      '2026-12-06T10:00:00.123Z',
    );
  });

  it('keeps explicit timezones', () => {
    expect(parseServerDate('2026-12-06T10:00:00+02:00').toISOString()).toBe(
      '2026-12-06T08:00:00.000Z',
    );
  });

  it('shows times in Athens time', () => {
    // 10:00 UTC in December is 12:00 in Athens
    expect(formatTime('2026-12-06T10:00:00')).toBe('12:00');
  });

  it('formats euros the Greek way', () => {
    expect(formatEuro('25.50').replace(/\s/g, ' ')).toBe('25,50 €');
  });
});
