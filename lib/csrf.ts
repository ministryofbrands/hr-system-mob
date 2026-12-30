import { NextRequest, NextResponse } from "next/server";

export const CSRF_COOKIE = "nexahr_csrf";
export const CSRF_HEADER = "x-csrf-token";

const STATE_CHANGING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Ensures any old/stale CSRF cookie is purged from the browser
 * so it is never exposed in the cookies storage table.
 */
export function ensureCsrfCookie(req: NextRequest, res: NextResponse): void {
  if (req.cookies.has(CSRF_COOKIE)) {
    res.cookies.set(CSRF_COOKIE, "", {
      path: "/",
      maxAge: 0,
      expires: new Date(0),
    });
  }
}

/**
 * Modern Origin, Fetch-Metadata, and Same-Origin verification.
 * Blocks any cross-site request forgery without requiring an exposed client-side cookie.
 */
export function verifyCsrf(req: NextRequest): boolean {
  // Safe read-only methods
  if (!STATE_CHANGING_METHODS.has(req.method)) return true;

  // 1. Check Fetch-Metadata header (supported by all modern browsers)
  const secFetchSite = req.headers.get("sec-fetch-site");
  if (secFetchSite === "cross-site") {
    return false; // Instantly block cross-site forged requests
  }

  // 2. Check Origin header against request Host
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");

  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost !== host) {
        return false;
      }
    } catch {
      return false;
    }
  }

  // 3. Check Referer header if Origin is not present
  const referer = req.headers.get("referer");
  if (!origin && referer && host) {
    try {
      const refererHost = new URL(referer).host;
      if (refererHost !== host) {
        return false;
      }
    } catch {
      return false;
    }
  }

  return true;
}
