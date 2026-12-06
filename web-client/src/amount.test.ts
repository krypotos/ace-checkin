import { describe, expect, it } from 'vitest';
import { parseAmount } from './amount';

describe('parseAmount', () => {
  it.each([
    ['10', '10.00'],
    ['10,5', '10.50'],
    ['10.50', '10.50'],
    [' 7,25 € ', '7.25'],
    ['0,01', '0.01'],
    ['1000', '1000.00'],
  ])('parses %j as %j', (input, expected) => {
    expect(parseAmount(input)).toBe(expected);
  });

  it.each(['', '0', '0,00', '-5', '10,123', '1000,01', 'abc', '1.000,00', '10,', ',5'])(
    'rejects %j',
    (input) => {
      expect(parseAmount(input)).toBeNull();
    },
  );
});
