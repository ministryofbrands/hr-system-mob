import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const url = new URL(req.url);
  const q = url.searchParams.get("q")?.trim();

  if (!q) {
    return NextResponse.json({ results: [] });
  }

  try {
    const searchUrl = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
      q
    )}&addressdetails=1&limit=8`;

    const res = await fetch(searchUrl, {
      headers: {
        "User-Agent": "NexaHR-System/1.0 (contact@nexahr.lk)",
        "Accept-Language": "en",
      },
      next: { revalidate: 3600 },
    });

    if (res.ok) {
      const list = await res.json();
      const results = (Array.isArray(list) ? list : []).map((item: any) => {
        const addr = item.address || {};
        const road = addr.road || addr.street || "";
        const suburb = addr.suburb || addr.neighbourhood || addr.city_district || "";
        const city = addr.city || addr.town || addr.municipality || addr.village || "";
        const country = addr.country || "";

        const shortName = [road, suburb, city].filter(Boolean).slice(0, 2).join(", ") || item.name || item.display_name.split(",")[0];

        return {
          lat: parseFloat(item.lat),
          lng: parseFloat(item.lon),
          displayName: item.display_name,
          shortName,
          city: city || suburb,
          country,
          type: item.type,
        };
      });

      return NextResponse.json({ results });
    }

    return NextResponse.json({ results: [] });
  } catch (err: any) {
    console.warn("Location search error:", err);
    return NextResponse.json({ results: [] });
  }
}
