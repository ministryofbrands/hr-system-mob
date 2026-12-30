import { supabaseAdmin } from "@/lib/supabase";

export type LogLevel = "info" | "warn" | "error";

/**
 * Writes a row to system_logs — backs both the "System Logs" and "Error
 * Logs" tabs in the Developer Console (Error Logs is just this table
 * filtered to level=error). Best-effort: a logging failure should never
 * break the calling request, so errors here are swallowed.
 */
export async function writeLog(level: LogLevel, source: string, message: string, meta: Record<string, unknown> = {}) {
  try {
    await supabaseAdmin.from("system_logs").insert({ level, source, message, meta });
  } catch {
    // Logging must never throw into the caller's request path.
  }
}

export const logInfo = (source: string, message: string, meta?: Record<string, unknown>) => writeLog("info", source, message, meta);
export const logWarn = (source: string, message: string, meta?: Record<string, unknown>) => writeLog("warn", source, message, meta);
export const logError = (source: string, message: string, meta?: Record<string, unknown>) => writeLog("error", source, message, meta);
