import { describe, it, expect } from "vitest";
import {
  daysUntilNextBirthday,
  formatBirthdayCountdown,
  formatMonthDay,
} from "@/lib/birthdays";

describe("daysUntilNextBirthday", () => {
  it("returns 0 when today is the birthday", () => {
    const today = new Date(2025, 6, 30); // July 30, 2025
    const dob = "1995-07-30";
    expect(daysUntilNextBirthday(dob, today)).toBe(0);
  });

  it("returns 1 when the birthday is tomorrow", () => {
    const today = new Date(2025, 6, 30); // July 30
    const dob = "1990-07-31";
    expect(daysUntilNextBirthday(dob, today)).toBe(1);
  });

  it("returns correct days when birthday is later this year", () => {
    const today = new Date(2025, 0, 1); // Jan 1
    const dob = "1990-12-31"; // Dec 31
    const days = daysUntilNextBirthday(dob, today);
    expect(days).toBe(364); // 2025 is not a leap year
  });

  it("wraps to next year if birthday has already passed this year", () => {
    const today = new Date(2025, 6, 30); // July 30
    const dob = "1990-01-15"; // Jan 15 — already passed
    const days = daysUntilNextBirthday(dob, today);
    // Next Jan 15 (2026) - July 30 (2025) ≈ 169 days
    expect(days).toBeGreaterThan(100);
    expect(days).toBeLessThan(200);
  });

  it("handles Feb 29 birthday in a non-leap year by using Feb 28", () => {
    const today = new Date(2025, 1, 27); // Feb 27, 2025 (non-leap)
    const dob = "2000-02-29"; // Feb 29
    const days = daysUntilNextBirthday(dob, today);
    // Feb 28, 2025 is the next occurrence — 1 day away
    expect(days).toBe(1);
  });

  it("never returns a negative value", () => {
    const dobs = ["1990-01-01", "1985-12-31", "2000-06-15", "1975-03-22"];
    const today = new Date(2025, 6, 30);
    dobs.forEach((dob) => {
      expect(daysUntilNextBirthday(dob, today)).toBeGreaterThanOrEqual(0);
    });
  });
});

describe("formatBirthdayCountdown", () => {
  it("shows celebration message when birthday is today", () => {
    expect(formatBirthdayCountdown(0)).toContain("today");
    expect(formatBirthdayCountdown(0)).toContain("🎉");
  });

  it("shows 'tomorrow' when birthday is 1 day away", () => {
    const result = formatBirthdayCountdown(1);
    expect(result).toContain("tomorrow");
    expect(result).toContain("🎂");
  });

  it("shows day count when birthday is within 30 days", () => {
    expect(formatBirthdayCountdown(7)).toContain("7");
    expect(formatBirthdayCountdown(30)).toContain("30");
    expect(formatBirthdayCountdown(15)).toContain("🎂");
  });

  it("shows day count without emoji when birthday is more than 30 days away", () => {
    const result = formatBirthdayCountdown(100);
    expect(result).toContain("100");
    expect(result).not.toContain("🎂");
    expect(result).not.toContain("🎉");
  });
});

describe("formatMonthDay", () => {
  it("formats a date as 'Mon DD'", () => {
    expect(formatMonthDay("1990-07-30")).toBe("Jul 30");
    expect(formatMonthDay("1990-01-01")).toBe("Jan 1");
    expect(formatMonthDay("1990-12-25")).toBe("Dec 25");
  });

  it("ignores the year component", () => {
    expect(formatMonthDay("1980-07-30")).toBe(formatMonthDay("2020-07-30"));
  });
});
