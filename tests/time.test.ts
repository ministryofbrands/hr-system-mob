import { describe, it, expect } from "vitest";
import {
  getColomboDate,
  getColomboTime,
  getColomboTimeWithSeconds,
  formatTimeDisplay,
  DEFAULT_TIMEZONE,
  AUTO_CHECKOUT_TIME,
  calculateHoursWorked,
  isPastAutoCheckoutCutoff,
  formatHoursWorked,
  formatHoursDetailed,
} from "@/lib/time";

describe("Time and Timezone Utility (Asia/Colombo)", () => {
  it("defaults to Asia/Colombo timezone", () => {
    expect(DEFAULT_TIMEZONE).toBe("Asia/Colombo");
  });

  it("sets AUTO_CHECKOUT_TIME to 17:15 (5:15 PM)", () => {
    expect(AUTO_CHECKOUT_TIME).toBe("17:15");
    expect(formatTimeDisplay(AUTO_CHECKOUT_TIME)).toBe("05:15 PM");
  });

  it("calculates work hours accurately between check-in and 17:15 auto checkout", () => {
    // 09:00 AM to 05:15 PM = 8 hours 15 mins = 8.25 hours
    expect(calculateHoursWorked("09:00", "17:15")).toBe(8.25);

    // 09:15 AM to 05:15 PM = 8.00 hours
    expect(calculateHoursWorked("09:15", "17:15")).toBe(8);

    // 12:30 PM (Half Day) to 05:15 PM = 4 hours 45 mins = 4.75 hours
    expect(calculateHoursWorked("12:30", "17:15")).toBe(4.75);

    // Empty or invalid input
    expect(calculateHoursWorked("", "17:15")).toBe(0);
  });

  it("checks if current time is past auto-checkout cutoff", () => {
    expect(isPastAutoCheckoutCutoff("17:15", "17:15")).toBe(true);
    expect(isPastAutoCheckoutCutoff("17:30", "17:15")).toBe(true);
    expect(isPastAutoCheckoutCutoff("19:00", "17:15")).toBe(true);
    expect(isPastAutoCheckoutCutoff("17:14", "17:15")).toBe(false);
    expect(isPastAutoCheckoutCutoff("12:00", "17:15")).toBe(false);
  });

  it("formats 24-hr time strings into clean 12-hr AM/PM format", () => {
    expect(formatTimeDisplay("09:15")).toBe("09:15 AM");
    expect(formatTimeDisplay("09:05")).toBe("09:05 AM");
    expect(formatTimeDisplay("12:00")).toBe("12:00 PM");
    expect(formatTimeDisplay("12:30")).toBe("12:30 PM");
    expect(formatTimeDisplay("13:00")).toBe("01:00 PM");
    expect(formatTimeDisplay("17:45")).toBe("05:45 PM");
    expect(formatTimeDisplay("00:00")).toBe("12:00 AM");
  });

  it("handles with seconds input e.g. 09:15:30", () => {
    expect(formatTimeDisplay("09:15:30")).toBe("09:15 AM");
    expect(formatTimeDisplay("17:00:00")).toBe("05:00 PM");
  });

  it("returns fallback for null or empty strings", () => {
    expect(formatTimeDisplay(null)).toBe("--:--");
    expect(formatTimeDisplay(undefined)).toBe("--:--");
    expect(formatTimeDisplay("")).toBe("--:--");
  });

  it("generates valid ISO date string YYYY-MM-DD for Colombo", () => {
    const d = new Date("2026-08-17T03:45:00.000Z"); // In UTC: 03:45, in Colombo (UTC+5:30): 09:15 AM
    const dateStr = getColomboDate(d);
    expect(dateStr).toBe("2026-08-17");
  });

  it("generates valid 24-hr time string HH:mm for Colombo", () => {
    const d = new Date("2026-08-17T03:45:00.000Z"); // UTC 03:45 -> Colombo 09:15
    const timeStr = getColomboTime(d);
    expect(timeStr).toBe("09:15");
  });

  it("generates valid 24-hr time string with seconds HH:mm:ss for Colombo", () => {
    const d = new Date("2026-08-17T03:45:22.000Z"); // UTC 03:45:22 -> Colombo 09:15:22
    const timeStr = getColomboTimeWithSeconds(d);
    expect(timeStr).toBe("09:15:22");
  });

  it("calculates work hours accurately with ISO strings and 12-hr AM/PM formats", () => {
    expect(calculateHoursWorked("2026-09-21T09:00:00", "2026-09-21T17:15:00")).toBe(8.25);
    expect(calculateHoursWorked("09:00 AM", "05:15 PM")).toBe(8.25);
    expect(calculateHoursWorked("09:00:15", "17:15:45")).toBe(8.25);
  });

  it("formats hours worked into human-readable strings", () => {
    expect(formatHoursWorked(8.25)).toBe("8h 15m");
    expect(formatHoursWorked(8)).toBe("8h");
    expect(formatHoursWorked(0.75)).toBe("45m");
    expect(formatHoursWorked(0)).toBe("0h");
    expect(formatHoursWorked(null)).toBe("0h");
  });

  it("formats hours worked into detailed strings with decimal hours", () => {
    expect(formatHoursDetailed(8.25)).toBe("8h 15m (8.25 hrs)");
    expect(formatHoursDetailed(8)).toBe("8h (8.00 hrs)");
    expect(formatHoursDetailed(0)).toBe("0h (0.00 hrs)");
  });
});

