/**
 * Pure date-math helpers for the employee's own birthday countdown, shown
 * in the Employee dashboard greeting box. The company-wide equivalent for
 * HR Admin/HR Director/Super Admin is computed in Postgres — see
 * supabase/migrations/0010_birthdays.sql — since that one needs to scan
 * every employee, not just the signed-in user.
 */

/** Days until `dob`'s next month/day occurrence (0 = today, wraps to next year if already passed). */
export function daysUntilNextBirthday(dob: string, now: Date = new Date()): number {
  const birth = new Date(dob + "T00:00:00");
  const year = now.getFullYear();

  let next = safeDate(year, birth.getMonth(), birth.getDate());
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (next < today) {
    next = safeDate(year + 1, birth.getMonth(), birth.getDate());
  }
  return Math.round((next.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

/** Builds Feb 29 -> Feb 28 for non-leap years instead of silently rolling into March. */
function safeDate(year: number, month: number, day: number): Date {
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(day, daysInMonth));
}

export function formatBirthdayCountdown(daysUntil: number): string {
  if (daysUntil === 0) return "Your birthday is today! 🎉";
  if (daysUntil === 1) return "Your birthday is tomorrow 🎂";
  if (daysUntil <= 30) return `Your birthday is in ${daysUntil} days 🎂`;
  return `Your birthday is in ${daysUntil} days`;
}

/** e.g. "Aug 14" — used for the HR-wide upcoming birthdays list. */
export function formatMonthDay(dob: string): string {
  const d = new Date(dob + "T00:00:00");
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
