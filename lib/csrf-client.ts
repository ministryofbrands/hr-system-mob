"use client";

/**
 * Standard secure request headers for client fetches.
 */
export function csrfHeaders(extra?: Record<string, string>): Record<string, string> {
  return {
    "Content-Type": "application/json",
    ...extra,
  };
}

/**
 * Form/multipart upload request headers.
 */
export function csrfHeadersForm(extra?: Record<string, string>): Record<string, string> {
  return {
    ...extra,
  };
}

/**
 * Legacy compatibility resolver.
 */
export async function waitForCsrfToken(): Promise<string | undefined> {
  return "";
}
