/** Sri Lanka timezone helpers for consistent display and device time conversion. */

export const SRI_LANKA_TZ = 'Asia/Colombo';
/** Offset used when a device timestamp has no timezone (Sri Lanka is UTC+5:30). */
export const SRI_LANKA_OFFSET = '+05:30';

export function formatColomboDate(
  iso: string | Date,
  options: Intl.DateTimeFormatOptions = {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  },
): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { ...options, timeZone: SRI_LANKA_TZ });
}

export function formatColomboTime(
  iso: string | Date,
  options: Intl.DateTimeFormatOptions = {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  },
): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-IN', { ...options, timeZone: SRI_LANKA_TZ });
}

export function formatColomboDateTime(iso: string | Date): string {
  return `${formatColomboDate(iso)} ${formatColomboTime(iso, { hour: '2-digit', minute: '2-digit' })}`;
}

/** YYYY-MM-DD for "today" in Asia/Colombo. */
export function getColomboDateString(d: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: SRI_LANKA_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

/**
 * Convert a calendar date range (YYYY-MM-DD) in Asia/Colombo to UTC ISO bounds
 * for querying timestamptz columns.
 */
export function getUtcBoundsForColomboDateRange(startStr: string, endStr: string) {
  const start = new Date(`${startStr}T00:00:00${SRI_LANKA_OFFSET}`);
  const end = new Date(`${endStr}T23:59:59.999${SRI_LANKA_OFFSET}`);
  return { start: start.toISOString(), end: end.toISOString() };
}

/**
 * Convert a device event time string to UTC ISO.
 * Bare timestamps (no offset) are treated as Sri Lanka local time (+05:30).
 */
export function deviceTimeToUtcIso(deviceTime: string): string {
  if (!deviceTime) return new Date().toISOString();
  if (/[+-]\d{2}:\d{2}$/.test(deviceTime) || deviceTime.endsWith('Z')) {
    return new Date(deviceTime).toISOString();
  }
  return new Date(deviceTime + SRI_LANKA_OFFSET).toISOString();
}

/** Current wall-clock time in Asia/Colombo as ISO-like local string with +05:30. */
export function nowColomboLocalIso(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: SRI_LANKA_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(new Date());

  const get = (type: string) => parts.find((p) => p.type === type)?.value || '00';
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}:${get('second')}${SRI_LANKA_OFFSET}`;
}
