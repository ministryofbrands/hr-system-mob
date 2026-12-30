import { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";

/**
 * Sliding-window rate limiter backed by Postgres (`rate_limit_hits`) rather
 * than an in-memory Map. An in-memory counter only works if every request
 * for a given key always lands on the same process — not true once this
 * app runs on more than one server instance / serverless invocation, which
 * is exactly the situation described for real-time notifications too.
 *
 * Usage:
 *   const { allowed, remaining } = await checkRateLimit("login", ip, 10, 60);
 *   if (!allowed) return 429
 */
export async function checkRateLimit(
  scope: string,
  key: string,
  maxHits: number,
  windowSeconds: number
): Promise<{ allowed: boolean; remaining: number }> {
  if (process.env.NODE_ENV === "development") {
    return { allowed: true, remaining: maxHits };
  }
  const windowStart = new Date(Date.now() - windowSeconds * 1000).toISOString();

  const { count } = await supabaseAdmin
    .from("rate_limit_hits")
    .select("id", { count: "exact", head: true })
    .eq("scope", scope)
    .eq("key", key)
    .gte("created_at", windowStart);

  const hits = count ?? 0;
  if (hits >= maxHits) {
    return { allowed: false, remaining: 0 };
  }

  // Record this attempt. Best-effort — if this insert fails we still let
  // the request through rather than hard-failing auth on a rate-limit bug.
  await supabaseAdmin.from("rate_limit_hits").insert({ scope, key }).then(
    () => {},
    () => {}
  );

  return { allowed: true, remaining: Math.max(0, maxHits - hits - 1) };
}

/** Best-effort client IP extraction behind common proxies/load balancers. */
export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  const realIp = req.headers.get("x-real-ip");
  if (realIp) return realIp.trim();
  return "unknown";
}
