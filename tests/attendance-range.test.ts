import { describe, it, expect } from "vitest";

describe("Attendance Range Filtering (Today, Month, Year)", () => {
  const sampleRecords = [
    { id: "1", date: "2026-01-15", status: "Present", hours: 8, checkIn: "08:55", checkOut: "17:15", notes: "Hikvision Terminal" },
    { id: "2", date: "2026-05-20", status: "Present", hours: 7.5, checkIn: "09:00", checkOut: "17:15", notes: "Manual HR Entry" },
    { id: "3", date: "2026-09-10", status: "Late", hours: 7.8, checkIn: "09:20", checkOut: "17:15", notes: "Fingerprint Terminal" },
    { id: "4", date: "2026-10-01", status: "Half Day", hours: 4.5, checkIn: "12:30", checkOut: "17:15", notes: "Half Day" },
    { id: "5", date: "2026-10-21", status: "Present", hours: 8.2, checkIn: "08:50", checkOut: "17:15", notes: "Terminal 01" },
    { id: "6", date: "2026-10-22", status: "Present", hours: 8.0, checkIn: "09:00", checkOut: "17:15", notes: "Optical Sensor" },
    { id: "7", date: "2025-11-12", status: "Present", hours: 8.0, checkIn: "09:00", checkOut: "17:15", notes: "Terminal 01" },
  ];

  it("filters correctly for Today's attendance", () => {
    const today = "2026-10-22";
    const filtered = sampleRecords.filter((r) => r.date === today);
    expect(filtered).toHaveLength(1);
    expect(filtered[0].id).toBe("6");
    expect(filtered[0].status).toBe("Present");
  });

  it("filters correctly for Current Month's attendance", () => {
    const monthStr = "2026-10";
    const filtered = sampleRecords.filter((r) => r.date.startsWith(monthStr));
    expect(filtered).toHaveLength(3);
    expect(filtered.map((r) => r.id)).toEqual(["4", "5", "6"]);
  });

  it("filters correctly for Current Year's attendance", () => {
    const yearStr = "2026";
    const filtered = sampleRecords.filter((r) => r.date.startsWith(yearStr));
    expect(filtered).toHaveLength(6);
    expect(filtered.find((r) => r.id === "7")).toBeUndefined();
  });

  it("computes 12-month distribution accurately across the calendar year", () => {
    const yearStr = "2026";
    const yearRecords = sampleRecords.filter((r) => r.date.startsWith(yearStr));
    const monthCounts = Array(12).fill(0);

    yearRecords.forEach((r) => {
      const mIdx = parseInt(r.date.slice(5, 7), 10) - 1;
      if (mIdx >= 0 && mIdx < 12) {
        monthCounts[mIdx]++;
      }
    });

    expect(monthCounts[0]).toBe(1); // Jan
    expect(monthCounts[4]).toBe(1); // May
    expect(monthCounts[8]).toBe(1); // Sep
    expect(monthCounts[9]).toBe(3); // Oct
    expect(monthCounts[10]).toBe(0); // Nov
    expect(monthCounts[11]).toBe(0); // Dec
  });

  it("distinguishes Biometric punches from Manual HR entries in yearly summary", () => {
    const yearRecords = sampleRecords.filter((r) => r.date.startsWith("2026"));
    let biometric = 0;
    let manual = 0;

    yearRecords.forEach((r) => {
      const n = r.notes.toLowerCase();
      if (n.includes("manual")) {
        manual++;
      } else {
        biometric++;
      }
    });

    expect(manual).toBe(1);
    expect(biometric).toBe(5);
  });

  it("filters correctly for a specific custom date", () => {
    const selectedDate = "2026-10-21";
    const filtered = sampleRecords.filter((r) => r.date === selectedDate);
    expect(filtered).toHaveLength(1);
    expect(filtered[0].id).toBe("5");
    expect(filtered[0].hours).toBe(8.2);
  });

  it("returns empty array when custom date has no attendance record", () => {
    const unrecordedDate = "2026-10-25";
    const filtered = sampleRecords.filter((r) => r.date === unrecordedDate);
    expect(filtered).toHaveLength(0);
  });

  it("navigates previous and next day correctly", () => {
    const baseDate = new Date("2026-10-22T00:00:00Z");

    const prevDate = new Date(baseDate);
    prevDate.setUTCDate(prevDate.getUTCDate() - 1);
    expect(prevDate.toISOString().slice(0, 10)).toBe("2026-10-21");

    const nextDate = new Date(baseDate);
    nextDate.setUTCDate(nextDate.getUTCDate() + 1);
    expect(nextDate.toISOString().slice(0, 10)).toBe("2026-10-23");
  });
});
