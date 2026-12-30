/**
 * Time and Timezone utility for NexaHR.
 * Default timezone: Asia/Colombo (Sri Lanka, UTC+5:30)
 */

export const DEFAULT_TIMEZONE = "Asia/Colombo";

/**
 * Returns current Sri Lanka date string "YYYY-MM-DD"
 */
export function getColomboDate(d = new Date()): string {
  try {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: DEFAULT_TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    return formatter.format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

/**
 * Returns current Sri Lanka 24-hour time string "HH:mm"
 */
export function getColomboTime(d = new Date()): string {
  try {
    const formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone: DEFAULT_TIMEZONE,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    return formatter.format(d);
  } catch {
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }
}

/**
 * Returns current Sri Lanka 24-hour time string with seconds "HH:mm:ss"
 */
export function getColomboTimeWithSeconds(d = new Date()): string {
  try {
    const formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone: DEFAULT_TIMEZONE,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
    return formatter.format(d);
  } catch {
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;
  }
}

export const AUTO_CHECKOUT_TIME = "17:15";

/**
 * Parses any time format (HH:mm, HH:mm:ss, ISO timestamp, 12h with AM/PM) into total minutes from midnight.
 */
export function parseTimeToMinutes(timeStr?: string | null): number | null {
  if (!timeStr) return null;
  const str = String(timeStr).trim();
  // Match HH:mm or HH:mm:ss, optionally preceded by T, space, or start-of-line, and optionally followed by AM/PM
  const match = str.match(/(?:[T\s]|^)(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*(AM|PM))?/i);
  if (!match) return null;
  let h = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  const ampm = match[4]?.toUpperCase();
  if (ampm === "PM" && h < 12) h += 12;
  if (ampm === "AM" && h === 12) h = 0;
  if (isNaN(h) || isNaN(m)) return null;
  return h * 60 + m;
}

/**
 * Formats a 24-hr time string (e.g. "09:15", "17:30"), ISO datetime, or 12-hr string into user-friendly "HH:MM AM/PM".
 */
export function formatTimeDisplay(timeStr?: string | null): string {
  if (!timeStr) return "--:--";
  const trimmed = String(timeStr).trim();
  const match = trimmed.match(/(?:[T\s]|^)(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*(AM|PM))?/i);
  if (!match) return trimmed;
  let h = parseInt(match[1], 10);
  const m = match[2];
  const existingAmpm = match[4]?.toUpperCase();
  if (existingAmpm) {
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${String(h12).padStart(2, "0")}:${m} ${existingAmpm}`;
  }
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, "0")}:${m} ${ampm}`;
}

/**
 * Calculates work hours between check-in and check-out (rounded to 2 decimal places).
 * Works reliably with 24-hr time strings, ISO timestamps, and 12-hr AM/PM formats.
 */
export function calculateHoursWorked(checkIn?: string | null, checkOut?: string | null): number {
  if (!checkIn || !checkOut) return 0;
  const inMins = parseTimeToMinutes(checkIn);
  const outMins = parseTimeToMinutes(checkOut);
  if (inMins === null || outMins === null) return 0;
  const totalMins = outMins - inMins;
  return Math.max(0, Math.round((totalMins / 60) * 100) / 100);
}

/**
 * Formats decimal hours into a human-readable display string, e.g. "8h 15m", "8h", or "45m".
 */
export function formatHoursWorked(hours: number | null | undefined): string {
  if (hours === null || hours === undefined || isNaN(hours) || hours <= 0) return "0h";
  const totalMinutes = Math.round(hours * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

/**
 * Formats decimal hours into a comprehensive string showing both human time and decimal hours,
 * e.g. "8h 15m (8.25 hrs)".
 */
export function formatHoursDetailed(hours: number | null | undefined): string {
  if (hours === null || hours === undefined || isNaN(hours) || hours <= 0) return "0h (0.00 hrs)";
  const human = formatHoursWorked(hours);
  return `${human} (${Number(hours).toFixed(2)} hrs)`;
}

/**
 * Checks if a given time is at or past the auto-checkout cutoff (default: 17:15).
 */
export function isPastAutoCheckoutCutoff(currentTime = getColomboTime(), cutoffTime = AUTO_CHECKOUT_TIME): boolean {
  return currentTime >= cutoffTime;
}
