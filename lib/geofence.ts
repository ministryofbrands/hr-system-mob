import { supabaseAdmin } from "@/lib/supabase";

export type CompanyGeofence = {
  lat: number;
  lng: number;
  name: string;
  radiusMeters: number;
  address?: string;
};

// Default HQ fallback if company has not customized its coordinates yet
export const DEFAULT_OFFICE_GEOFENCE: CompanyGeofence = {
  lat: 6.9034,
  lng: 79.8542,
  name: "Head Office (Colombo 03)",
  radiusMeters: 500,
  address: "Colombo 03, Sri Lanka",
};

/**
 * Computes exact surface distance between two GPS coordinates using the Haversine formula in meters.
 */
export function calculateDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000; // Earth radius in meters
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

/**
 * Checks whether an employee's GPS position is within the authorized office radius.
 */
export function checkGeofenceBreach(
  empLat: number | null | undefined,
  empLng: number | null | undefined,
  office: CompanyGeofence
): { isBreached: boolean; distanceMeters: number | null } {
  if (empLat == null || empLng == null) {
    return { isBreached: false, distanceMeters: null };
  }

  const distance = calculateDistanceMeters(empLat, empLng, office.lat, office.lng);
  const isBreached = distance > office.radiusMeters;
  return { isBreached, distanceMeters: distance };
}

/**
 * Retrieves the configured office coordinates and geofence radius for a company.
 */
export async function getCompanyOfficeGeofence(companyId?: string | null): Promise<CompanyGeofence> {
  if (!companyId) return DEFAULT_OFFICE_GEOFENCE;

  const { data: company } = await supabaseAdmin
    .from("companies")
    .select("office_lat, office_lng, office_name, geofence_radius_meters, address, active_modules")
    .eq("id", companyId)
    .maybeSingle();

  if (!company) return DEFAULT_OFFICE_GEOFENCE;

  // Check direct columns or active_modules fallback
  const fallback = (company.active_modules as any)?.geofence || {};

  const lat =
    company.office_lat != null
      ? Number(company.office_lat)
      : fallback.lat != null
      ? Number(fallback.lat)
      : DEFAULT_OFFICE_GEOFENCE.lat;

  const lng =
    company.office_lng != null
      ? Number(company.office_lng)
      : fallback.lng != null
      ? Number(fallback.lng)
      : DEFAULT_OFFICE_GEOFENCE.lng;

  const name =
    company.office_name ||
    fallback.name ||
    company.address ||
    DEFAULT_OFFICE_GEOFENCE.name;

  const radiusMeters =
    company.geofence_radius_meters != null
      ? Number(company.geofence_radius_meters)
      : fallback.radiusMeters != null
      ? Number(fallback.radiusMeters)
      : DEFAULT_OFFICE_GEOFENCE.radiusMeters;

  return {
    lat: Math.round(lat * 100000) / 100000,
    lng: Math.round(lng * 100000) / 100000,
    name,
    radiusMeters,
    address: company.address || DEFAULT_OFFICE_GEOFENCE.address,
  };
}
