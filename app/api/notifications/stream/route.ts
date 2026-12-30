import { NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { subscribe } from "@/lib/events";
import { supabaseAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";

// Server-Sent Events: pushes new notifications to the browser instantly
// via the in-process bus (lib/events.ts) when the write and this connection
// happen to land on the same server instance. That in-memory bus can't see
// writes made on a *different* instance, though — true on any deployment
// that runs more than one Node process (serverless, multiple containers,
// etc). The poll below is the correctness backstop: it picks up anything
// the in-memory push missed within a few seconds, deduping against
// whatever's already been sent so nothing is delivered twice.
const POLL_INTERVAL_MS = 4000;

// How often to re-run the authoritative (DB-backed) session check on an
// already-open connection. Without this, an account deactivated/offboarded
// right after connecting could keep receiving live notifications for as
// long as the browser holds the SSE connection open (which reconnects
// automatically), since the initial getSession() call only proves the
// account was active at connect time.
const REVALIDATE_INTERVAL_MS = 60_000;

export async function GET(req: NextRequest) {
  // Authoritative check: verifies the JWT signature AND that the account
  // is still active in the DB (blocks a still-valid JWT for an account
  // that was just deactivated/offboarded) — see lib/auth.ts getSession().
  const session = await getSession();
  if (!session) return new Response("Unauthorized", { status: 401 });

  const encoder = new TextEncoder();
  let unsubscribe: () => void = () => {};
  const seen = new Set<string>();
  let cursor = new Date().toISOString();

  const stream = new ReadableStream({
    start(controller) {
      const send = (event: { type: string; data: unknown }) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      };
      // Initial comment keeps some proxies from buffering/closing the stream.
      controller.enqueue(encoder.encode(`: connected\n\n`));

      unsubscribe = subscribe(session.sub, (event) => {
        const id = (event.data as { id?: string } | null)?.id;
        if (id) seen.add(id);
        send(event);
      });

      const poll = setInterval(async () => {
        const { data: rows } = await supabaseAdmin
          .from("notifications")
          .select("*")
          .eq("user_id", session.sub)
          .gt("created_at", cursor)
          .order("created_at", { ascending: true });
        for (const row of rows || []) {
          cursor = row.created_at;
          if (seen.has(row.id)) continue;
          seen.add(row.id);
          send({ type: "notification", data: row });
        }
      }, POLL_INTERVAL_MS);

      const heartbeat = setInterval(() => {
        controller.enqueue(encoder.encode(`: ping\n\n`));
      }, 25000);

      // Close the connection if the account is deactivated/offboarded
      // while the stream is still open, instead of waiting for the JWT
      // to expire (up to 7 days) or the browser to reconnect.
      const revalidate = setInterval(async () => {
        const { data } = await supabaseAdmin
          .from("users")
          .select("account_status, deleted_at")
          .eq("id", session.sub)
          .single();
        if (!data || data.account_status !== "active" || data.deleted_at) {
          clearInterval(heartbeat);
          clearInterval(poll);
          clearInterval(revalidate);
          unsubscribe();
          controller.close();
        }
      }, REVALIDATE_INTERVAL_MS);

      req.signal.addEventListener("abort", () => {
        clearInterval(heartbeat);
        clearInterval(poll);
        clearInterval(revalidate);
        unsubscribe();
        controller.close();
      });
    },
    cancel() {
      unsubscribe();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
