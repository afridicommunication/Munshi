/**
 * Local Date & Time formatting utilities.
 * Ensures consistent YYYY-MM-DD and YYYY-MM-DD HH:mm timestamps in local time
 * without UTC drift or timezone rollover anomalies.
 */

export const formatLocalDate = (d: Date = new Date()): string => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const formatLocalTimestamp = (d: Date = new Date(), includeSeconds = false): string => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  if (includeSeconds) {
    const seconds = String(d.getSeconds()).padStart(2, '0');
    return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
  }
  return `${year}-${month}-${day} ${hours}:${minutes}`;
};

export const getOffsetDate = (
  daysAgo: number,
  hours = 10,
  minutes = 0,
  baseDate: Date = new Date()
): Date => {
  return new Date(
    baseDate.getFullYear(),
    baseDate.getMonth(),
    baseDate.getDate() - daysAgo,
    hours,
    minutes,
    0
  );
};

export const getOffsetTimestamp = (
  daysAgo: number,
  hours = 10,
  minutes = 0,
  baseDate: Date = new Date()
): string => {
  const date = getOffsetDate(daysAgo, hours, minutes, baseDate);
  return formatLocalTimestamp(date);
};

export const getOffsetDateString = (
  daysAgo: number,
  baseDate: Date = new Date()
): string => {
  const date = getOffsetDate(daysAgo, 0, 0, baseDate);
  return formatLocalDate(date);
};

/**
 * Returns the next calendar day in YYYY-MM-DD format given a YYYY-MM-DD string.
 */
export const getNextBusinessDate = (businessDate: string = formatLocalDate()): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((businessDate || '').trim());
  if (!m) return getOffsetDateString(-1);
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + 1, 12, 0, 0);
  return formatLocalDate(d);
};

export const isValidBusinessTimestamp = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}\s\d{2}:\d{2}(:\d{2})?$/.test(value.trim());

/**
 * Resolves the effective timestamp when recording an entry after the current shift is closed.
 * `next_business_day` assigns `YYYY-MM-DD 00:01` of the next day so it lands on tomorrow's drawer.
 */
export const buildNextBusinessDayTimestamp = (todayDate: string = formatLocalDate()): string =>
  `${getNextBusinessDate(todayDate)} 00:01`;

