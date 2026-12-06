// Formatting for the Greek UI. Times are shown in the club's timezone regardless of
// the laptop's own clock settings.

const CLUB_TIMEZONE = 'Europe/Athens';

const euroFormat = new Intl.NumberFormat('el-GR', { style: 'currency', currency: 'EUR' });
const timeFormat = new Intl.DateTimeFormat('el-GR', {
  timeZone: CLUB_TIMEZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** Server timestamps are naive UTC ("2026-12-06T10:00:00"); mark them as UTC before parsing. */
export function parseServerDate(timestamp: string): Date {
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/.test(timestamp);
  return new Date(hasZone ? timestamp : `${timestamp}Z`);
}

export function formatTime(timestamp: string): string {
  return timeFormat.format(parseServerDate(timestamp));
}

export function formatEuro(amount: string | number): string {
  return euroFormat.format(Number(amount));
}
