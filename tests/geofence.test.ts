import { describe, expect, it } from "vitest";
import { calculateDistanceMeters, checkGeofenceBreach, DEFAULT_OFFICE_GEOFENCE } from "@/lib/geofence";

describe("Geofencing & Distance Calculations", () => {
  it("computes 0 meters for identical coordinates", () => {
    const d = calculateDistanceMeters(6.9034, 79.8542, 6.9034, 79.8542);
    expect(d).toBe(0);
  });

  it("calculates realistic surface distances in meters", () => {
    // Distance between Colombo 03 (6.9034, 79.8542) and Colombo Fort (6.9344, 79.8428) is ~3.6 km
    const d = calculateDistanceMeters(6.9034, 79.8542, 6.9344, 79.8428);
    expect(d).toBeGreaterThan(3000);
    expect(d).toBeLessThan(4200);
  });

  it("detects when employee is inside office radius (no breach)", () => {
    const office = { ...DEFAULT_OFFICE_GEOFENCE, radiusMeters: 500 };
    // Exact same coordinates or 50 meters away
    const result = checkGeofenceBreach(6.9035, 79.8543, office);
    expect(result.isBreached).toBe(false);
    expect(result.distanceMeters).toBeLessThanOrEqual(500);
  });

  it("detects when employee is outside office radius (breach detected)", () => {
    const office = { ...DEFAULT_OFFICE_GEOFENCE, radiusMeters: 500 };
    // Coordinates 5km away in Kaduwela
    const result = checkGeofenceBreach(6.9319, 79.9839, office);
    expect(result.isBreached).toBe(true);
    expect(result.distanceMeters).toBeGreaterThan(500);
  });

  it("handles null or missing coordinates gracefully", () => {
    const office = DEFAULT_OFFICE_GEOFENCE;
    const result = checkGeofenceBreach(null, null, office);
    expect(result.isBreached).toBe(false);
    expect(result.distanceMeters).toBeNull();
  });
});
