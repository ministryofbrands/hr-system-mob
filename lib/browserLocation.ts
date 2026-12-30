export type ResolvedLocation = {
  lat: number;
  lng: number;
  name: string;
  address: string;
  city: string;
  accuracyMeters?: number;
  source: "gps" | "ip" | "default";
};

/**
 * Gets device GPS coordinates with high accuracy and reverse geocodes the address.
 * Falls back gracefully to IP-based geolocation if browser GPS is blocked/unavailable.
 */
export async function acquireDeviceLocation(): Promise<ResolvedLocation> {
  let lat: number | null = null;
  let lng: number | null = null;
  let accuracyMeters: number | undefined = undefined;
  let source: "gps" | "ip" | "default" = "default";
  let resolvedCity = "Colombo";
  let resolvedName = "Headquarters Office";
  let resolvedAddress = "";

  // Helper promise for browser geolocation
  const getGps = (highAccuracy: boolean, timeoutMs: number) =>
    new Promise<GeolocationPosition>((resolve, reject) => {
      if (typeof navigator === "undefined" || !navigator.geolocation) {
        return reject(new Error("Geolocation not supported by browser"));
      }
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: highAccuracy,
        timeout: timeoutMs,
        maximumAge: 0,
      });
    });

  // 1. Try Browser HTML5 Geolocation API with high accuracy
  if (typeof navigator !== "undefined" && navigator.geolocation) {
    try {
      const position = await getGps(true, 10000);
      lat = position.coords.latitude;
      lng = position.coords.longitude;
      accuracyMeters = Math.round(position.coords.accuracy);
      source = "gps";
    } catch (err: any) {
      console.warn("High-accuracy GPS failed, trying standard accuracy:", err?.message || err);
      // Try standard accuracy fallback (WiFi/cellular triangulation on desktops/laptops)
      try {
        const position = await getGps(false, 8000);
        lat = position.coords.latitude;
        lng = position.coords.longitude;
        accuracyMeters = Math.round(position.coords.accuracy);
        source = "gps";
      } catch (fallbackErr: any) {
        console.warn("Standard GPS also failed, falling back to IP detection:", fallbackErr?.message || fallbackErr);
      }
    }
  }

  // 2. Fallback to Server-Side IP lookup if GPS failed or permission denied
  if (lat == null || lng == null) {
    try {
      const ipRes = await fetch("/api/geolocation/ip", { credentials: "include" });
      if (ipRes.ok) {
        const ipData = await ipRes.json();
        if (ipData.lat && ipData.lng) {
          lat = ipData.lat;
          lng = ipData.lng;
          resolvedCity = ipData.city || resolvedCity;
          resolvedName = ipData.name || resolvedName;
          resolvedAddress = ipData.address || resolvedAddress;
          source = "ip";
        }
      }
    } catch (ipErr) {
      console.warn("Server IP lookup failed:", ipErr);
    }
  }

  // 3. Fallback to Direct Client IP lookup if server IP returned local/default
  if (lat == null || lng == null) {
    try {
      const directIpRes = await fetch("https://ipwho.is/", { signal: AbortSignal.timeout(5000) });
      if (directIpRes.ok) {
        const d = await directIpRes.json();
        if (d.success && d.latitude && d.longitude) {
          lat = d.latitude;
          lng = d.longitude;
          resolvedCity = d.city || resolvedCity;
          resolvedName = `${d.city || "Office"} Location`;
          resolvedAddress = `${d.city || ""}, ${d.country || ""}`;
          source = "ip";
        }
      }
    } catch (directErr) {
      console.warn("Direct IP lookup failed:", directErr);
    }
  }

  // 4. Ultimate fallback (Colombo HQ)
  if (lat == null || lng == null) {
    lat = 6.9034;
    lng = 79.8542;
    source = "default";
  }

  lat = Math.round(lat * 10000000) / 10000000;
  lng = Math.round(lng * 10000000) / 10000000;

  // 5. Reverse Geocode coordinates to readable Office Name and Street Address
  try {
    const revRes = await fetch(`/api/geolocation/reverse?lat=${lat}&lng=${lng}`, { credentials: "include" });
    if (revRes.ok) {
      const revData = await revRes.json();
      return {
        lat,
        lng,
        name: revData.name || resolvedName || "Headquarters Office",
        address: revData.address || resolvedAddress || `${lat}, ${lng}`,
        city: revData.city || resolvedCity || "Colombo",
        accuracyMeters,
        source,
      };
    }
  } catch (revErr) {
    console.warn("Reverse geocode error:", revErr);
  }

  return {
    lat,
    lng,
    name: resolvedName || "Headquarters Office",
    address: resolvedAddress || `GPS: ${lat}, ${lng}`,
    city: resolvedCity || "Colombo",
    accuracyMeters,
    source,
  };
}
