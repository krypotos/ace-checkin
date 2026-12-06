// Payment amount input. Staff type amounts the Greek way ("10,50") or with a dot;
// the server accepts 0.01 to 1000.00 with at most two decimals.

export const MAX_AMOUNT = 1000;

/** Parse a typed amount into the API format ("10.50"), or null if it is not valid. */
export function parseAmount(input: string): string | null {
  const normalized = input.trim().replace(/\s|€/g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  const value = Number(normalized);
  if (value <= 0 || value > MAX_AMOUNT) return null;
  return value.toFixed(2);
}
