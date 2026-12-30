import { generateSalarySuggestion, EducationLevel } from "@/lib/salary-calculation";
import { createClient } from "@supabase/supabase-js";
import { corsHeaders } from "@/lib/cors";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

export async function POST(request: Request) {
  if (request.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { educationLevel, department, experienceYears } = await request.json();

    // Validate inputs
    if (!educationLevel) {
      return new Response(
        JSON.stringify({ error: "educationLevel is required" }),
        {
          status: 400,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        }
      );
    }

    const validEducationLevels: EducationLevel[] = [
      "High School",
      "Diploma",
      "Bachelor",
      "Master",
      "PhD",
      "Professional Certificate",
    ];

    if (!validEducationLevels.includes(educationLevel)) {
      return new Response(
        JSON.stringify({
          error: `Invalid education level. Must be one of: ${validEducationLevels.join(", ")}`,
        }),
        {
          status: 400,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        }
      );
    }

    // Generate salary suggestion
    const suggestion = generateSalarySuggestion(
      educationLevel,
      department || "General",
      experienceYears || 0
    );

    return new Response(JSON.stringify(suggestion), {
      status: 200,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  } catch (error) {
    console.error("Salary calculation error:", error);
    return new Response(
      JSON.stringify({
        error: "Failed to calculate salary",
        details: error instanceof Error ? error.message : "Unknown error",
      }),
      {
        status: 500,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      }
    );
  }
}

export async function GET(request: Request) {
  // GET endpoint to fetch salary mapping
  try {
    const url = new URL(request.url);
    const educationLevel = url.searchParams.get("education");

    if (!educationLevel) {
      return new Response(
        JSON.stringify({ error: "education parameter required" }),
        {
          status: 400,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        }
      );
    }

    const suggestion = generateSalarySuggestion(
      educationLevel as EducationLevel,
      "General",
      0
    );

    return new Response(JSON.stringify(suggestion), {
      status: 200,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  } catch (error) {
    console.error("Error fetching salary info:", error);
    return new Response(
      JSON.stringify({
        error: "Failed to fetch salary information",
      }),
      {
        status: 500,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      }
    );
  }
}
