import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Extract client IP address from standard headers
  const forwardedFor = req.headers.get("x-forwarded-for");
  const realIp = req.headers.get("x-real-ip");
  const cfIp = req.headers.get("cf-connecting-ip");
  const clientIp = cfIp || (forwardedFor ? forwardedFor.split(",")[0].trim() : null) || realIp || "";

  let lat: number | null = null;
  let lng: number | null = null;
  let city = "Colombo";
  let country = "Sri Lanka";
  let isp = "";

  // 1. Try ipwho.is with IP or direct
  try {
    const targetUrl = clientIp && clientIp !== "127.0.0.1" && clientIp !== "::1"
      ? `https://ipwho.is/${clientIp}`
      : "https://ipwho.is/";
    const res = await fetch(targetUrl, { signal: AbortSignal.timeout(4000) });
    if (res.ok) {
      const data = await res.json();
      if (data.success && data.latitude && data.longitude) {
        lat = data.latitude;
        lng = data.longitude;
        city = data.city || city;
        country = data.country || country;
        isp = data.connection?.isp || "";
      }
    }
  } catch (err) {
    console.warn("ipwho.is failed in server route:", err);
  }

  // 2. Fallback to ipapi.co if needed
  if (lat == null || lng == null) {
    try {
      const res = await fetch("https://ipapi.co/json/", { signal: AbortSignal.timeout(4000) });
      if (res.ok) {
        const data = await res.json();
        if (data.latitude && data.longitude) {
          lat = data.latitude;
          lng = data.longitude;
          city = data.city || city;
          country = data.country_name || country;
          isp = data.org || "";
        }
      }
    } catch (err) {
      console.warn("ipapi.co failed in server route:", err);
    }
  }

  // 3. Fallback default
  if (lat == null || lng == null) {
    lat = 6.9034;
    lng = 79.8542;
  }

  lat = Math.round(lat * 100000) / 100000;
  lng = Math.round(lng * 100000) / 100000;

  return NextResponse.json({
    lat,
    lng,
    city,
    country,
    isp,
    name: `${city} Office Area`,
    address: `${city}, ${country}`,
    source: "ip",
  });
}
