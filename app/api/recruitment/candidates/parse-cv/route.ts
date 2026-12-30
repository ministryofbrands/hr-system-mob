import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { parseCVWithGemini } from "@/lib/gemini-ai";

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const allowedRoles = ["super_admin", "system_admin", "hr_director", "hr_admin"];
  if (!session.isPlatformAdmin && !allowedRoles.includes(session.role)) {
    return NextResponse.json({ error: "Forbidden - Candidate parsing is restricted to HR Admins" }, { status: 403 });
  }

  try {
    const formData = await req.formData();
    const jobPostingId = formData.get("jobPostingId") as string;
    const files = formData.getAll("files") as File[];

    if (!jobPostingId || files.length === 0) {
      return NextResponse.json({ error: "Job Posting ID and at least 1 CV file are required." }, { status: 400 });
    }

    // Fetch Job Posting details for contextual AI matching
    const { data: posting, error: postingErr } = await supabaseAdmin
      .from("job_postings")
      .select("id, title, description, department")
      .eq("id", jobPostingId)
      .single();

    if (postingErr || !posting) {
      return NextResponse.json({ error: "Selected job posting not found." }, { status: 404 });
    }

    const createdCandidates = [];

    for (const file of files) {
      // Convert File arrayBuffer to text string
      let rawText = "";
      try {
        const buffer = await file.arrayBuffer();
        const decoder = new TextDecoder("utf-8");
        rawText = decoder.decode(buffer);
        // Replace unprintable binary characters for pdf/docx buffer fallbacks
        rawText = rawText.replace(/[\x00-\x09\x0B\x0C\x0E-\x1F\x7F-\x9F]/g, " ");
      } catch (err) {
        console.warn("Buffer decoding warning for file:", file.name, err);
        rawText = `Candidate resume file content for ${file.name}.`;
      }

      // Parse with Gemini AI
      const parsed = await parseCVWithGemini({
        jobTitle: posting.title,
        jobDescription: posting.description,
        cvText: rawText,
        fileName: file.name,
      });

      const newCandidate: Record<string, any> = {
        job_posting_id: posting.id,
        name: parsed.name,
        email: parsed.email,
        phone: parsed.phone,
        stage: parsed.recommended_stage || "applied",
        notes: `[ATS AI Summary]: ${parsed.summary} (Parsed from file: ${file.name})`,
        resume_url: `/uploads/resumes/${Date.now()}_${file.name.replaceAll(" ", "_")}`,
        ats_match_score: parsed.ats_match_score,
        parsed_skills: parsed.skills,
        experience_years: parsed.experience_years,
        parsed_summary: parsed.summary,
        raw_resume_text: rawText.slice(0, 4000),
      };

      let { data: inserted, error: insertErr } = await supabaseAdmin
        .from("candidates")
        .insert(newCandidate)
        .select()
        .single();

      // Graceful fallback if database table does not yet have 0068 ATS columns
      if (insertErr && (insertErr.message?.includes("ats_match_score") || insertErr.code === "42703")) {
        const { ats_match_score, parsed_skills, experience_years, parsed_summary, raw_resume_text, ...fallback } = newCandidate;
        const retry = await supabaseAdmin
          .from("candidates")
          .insert(fallback)
          .select()
          .single();
        inserted = retry.data;
        insertErr = retry.error;
      }

      if (inserted) {
        createdCandidates.push(inserted);
      } else if (insertErr) {
        console.error("Error inserting parsed candidate:", insertErr);
      }
    }

    return NextResponse.json({
      success: true,
      count: createdCandidates.length,
      candidates: createdCandidates,
    });
  } catch (err: any) {
    console.error("Parse CV API error:", err);
    return NextResponse.json({ error: err?.message || "Internal server error parsing CVs" }, { status: 500 });
  }
}
