/**
 * CORS Headers Configuration
 * Used for API endpoints to handle cross-origin requests
 */

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, X-CSRF-Token",
  "Access-Control-Max-Age": "86400",
};

/**
 * Get CORS headers for a specific origin
 */
export function getCorsHeaders(origin?: string) {
  return {
    ...corsHeaders,
    "Access-Control-Allow-Origin": origin || "*",
  };
}
