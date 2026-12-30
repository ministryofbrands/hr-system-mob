import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const url = new URL(req.url);
  const lat = url.searchParams.get("lat");
  const lng = url.searchParams.get("lng");

  if (!lat || !lng) {
    return NextResponse.json({ error: "Latitude and Longitude required" }, { status: 400 });
  }

  try {
    // Reverse geocode using OpenStreetMap Nominatim API with standard User-Agent
    const nominatimUrl = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`;
    const res = await fetch(nominatimUrl, {
      headers: {
        "User-Agent": "NexaHR-System/1.0 (contact@nexahr.lk)",
        "Accept-Language": "en",
      },
      next: { revalidate: 3600 },
    });

    if (res.ok) {
      const data = await res.json();
      const addr = data.address || {};
      const building = addr.building || addr.office || addr.commercial || addr.amenity || "";
      const road = addr.road || addr.street || "";
      const suburb = addr.suburb || addr.neighbourhood || addr.city_district || "";
      const city = addr.city || addr.town || addr.municipality || addr.village || addr.county || "";
      const country = addr.country || "Sri Lanka";

      const shortParts = [building, road, suburb, city].filter(Boolean);
      const shortName = shortParts.length > 0 ? shortParts.slice(0, 2).join(", ") : (data.name || "Headquarters Office");
      const fullAddress = [road, suburb, city, country].filter(Boolean).join(", ") || data.display_name || "";

      return NextResponse.json({
        name: shortName,
        address: fullAddress,
        city: city || suburb || "Colombo",
        raw: data,
      });
    }

    return NextResponse.json({
      name: `Office at (${parseFloat(lat).toFixed(4)}, ${parseFloat(lng).toFixed(4)})`,
      address: `Lat: ${lat}, Lng: ${lng}`,
      city: "Colombo",
    });
  } catch (err: any) {
    return NextResponse.json({
      name: `Office (${parseFloat(lat).toFixed(4)}, ${parseFloat(lng).toFixed(4)})`,
      address: `Lat: ${lat}, Lng: ${lng}`,
      city: "Colombo",
    });
  }
}
