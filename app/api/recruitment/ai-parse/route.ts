import { NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";

// Standard skill matrices by job title domain
const DOMAIN_SKILLS: Record<string, string[]> = {
  software: ["React", "TypeScript", "JavaScript", "Node.js", "Git", "SQL", "REST APIs", "HTML/CSS", "Python", "Docker"],
  engineer: ["Software Engineering", "Algorithms", "Data Structures", "System Design", "Git", "TypeScript", "Unit Testing"],
  developer: ["Frontend Development", "Backend Development", "JavaScript", "React", "Node.js", "REST APIs", "Databases"],
  hr: ["Talent Acquisition", "Employee Relations", "HRIS", "Labor Law", "Onboarding", "Performance Management"],
  recruiter: ["Sourcing", "Screening", "Interviewing", "Applicant Tracking", "Talent Acquisition"],
  finance: ["Accounting", "General Ledger", "Financial Analysis", "Tax Compliance", "Bank Reconciliation", "Audit"],
  accountant: ["Financial Reporting", "Bookkeeping", "Accounts Payable", "Tax Filing", "Excel", "ERP Systems"],
  sales: ["Lead Generation", "CRM Management", "Negotiation", "Client Acquisition", "Sales Pipeline"],
};

export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!requireRole(session, ["system_admin", "hr_director", "hr_admin", "super_admin"]) && !(await hasPermission(session, "recruitment.manage"))) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { candidateName, jobTitle, resumeText, skills } = await req.json();

    if (!jobTitle || typeof jobTitle !== "string") {
      return NextResponse.json({ error: "Job title is required for AI parsing" }, { status: 400 });
    }

    const textToAnalyze = (typeof resumeText === "string" ? resumeText : "").trim();
    const name = (candidateName || "Applicant").trim();

    // Determine target skills
    const userProvidedSkills = Array.isArray(skills) ? skills.map((s: any) => String(s).trim()).filter(Boolean) : [];
    let domainTargetSkills: string[] = [];
    const titleLower = jobTitle.toLowerCase();

    for (const [domain, dSkills] of Object.entries(DOMAIN_SKILLS)) {
      if (titleLower.includes(domain)) {
        domainTargetSkills = [...domainTargetSkills, ...dSkills];
      }
    }

    if (domainTargetSkills.length === 0) {
      domainTargetSkills = ["Communication", "Problem Solving", "Project Management", "Team Collaboration"];
    }

    // Combine user-provided skills with domain target skills
    const allTargetSkills = Array.from(new Set([...userProvidedSkills, ...domainTargetSkills]));

    // Try Google Gemini API if GEMINI_API_KEY is configured
    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey && textToAnalyze.length > 10) {
      try {
        const prompt = `You are an expert ATS (Applicant Tracking System) CV parser and HR Talent Acquisition specialist.
Analyze the following candidate resume against the target job position and required skills.

Target Job Title: "${jobTitle}"
Required/Target Skills: ${allTargetSkills.join(", ")}
Candidate Resume Content:
"""
${textToAnalyze}
"""

Evaluate strictly based ONLY on the provided candidate resume content.
If the text is gibberish, random keyboard characters, non-resume text, or completely lacks relevant qualifications, assign a matchScore of 0-10% and recommend "Not Recommended (Invalid / Non-Matching Resume)".

Respond ONLY with a valid JSON object matching this structure with no markdown or extra text:
{
  "matchScore": number (0 to 100 integer),
  "matchingSkills": string[] (skills found in the resume matching the job),
  "missingSkills": string[] (important target skills missing from the resume),
  "aiRecommendation": "Top Tier Hire (Exceptional Fit)" | "Recommended for Interview" | "Consider with Skill Development" | "Not Recommended (Low Skill Fit)" | "Not Recommended (Invalid / Non-Matching Resume)",
  "executiveSummary": "2-3 sentences explaining candidate fit and reasoning based strictly on the text provided."
}`;

        const geminiRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: "application/json", temperature: 0.1 },
          }),
        });

        if (geminiRes.ok) {
          const gData = await geminiRes.json();
          const rawText = gData?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (rawText) {
            const cleaned = rawText.replace(/```json/g, "").replace(/```/g, "").trim();
            const parsed = JSON.parse(cleaned);
            return NextResponse.json({
              success: true,
              data: {
                candidateName: name,
                jobTitle,
                matchScore: Math.min(100, Math.max(0, Number(parsed.matchScore) || 0)),
                matchingSkills: Array.isArray(parsed.matchingSkills) ? parsed.matchingSkills : [],
                missingSkills: Array.isArray(parsed.missingSkills) ? parsed.missingSkills : [],
                aiRecommendation: String(parsed.aiRecommendation || "Not Recommended"),
                executiveSummary: String(parsed.executiveSummary || "Analyzed by Google Gemini AI."),
                parsedAt: new Date().toISOString(),
              },
            });
          }
        }
      } catch (err) {
        console.warn("Gemini ATS parse error, falling back to local NLP engine:", err);
      }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // REAL LOCAL NLP & ATS FILTER ENGINE (No API Key or Fallback)
    // ─────────────────────────────────────────────────────────────────────────
    const resumeLower = textToAnalyze.toLowerCase();

    // Check for empty or gibberish text
    const words = textToAnalyze.split(/\s+/).filter(Boolean);
    const hasVowels = /[aeiouy]/i.test(textToAnalyze);
    const avgWordLength = words.length > 0 ? textToAnalyze.length / words.length : 0;
    const specialCharCount = (textToAnalyze.match(/[^a-zA-Z0-9\s]/g) || []).length;
    const isGibberish = textToAnalyze.length < 15 || !hasVowels || avgWordLength > 20 || specialCharCount > textToAnalyze.length * 0.4;

    if (isGibberish || words.length < 3) {
      return NextResponse.json({
        success: true,
        data: {
          candidateName: name,
          jobTitle,
          matchScore: 0,
          matchingSkills: [],
          missingSkills: allTargetSkills.slice(0, 6),
          aiRecommendation: "Not Recommended (Invalid / Non-Matching Resume)",
          executiveSummary: `The submitted resume content for ${name} appears to be invalid, non-standard, or gibberish text. No recognizable professional background or technical skills were detected for the ${jobTitle} role.`,
          parsedAt: new Date().toISOString(),
        },
      });
    }

    // Perform actual skill extraction against the candidate's resume text
    const matchingSkills: string[] = [];
    const missingSkills: string[] = [];

    for (const skill of allTargetSkills) {
      const skillClean = skill.trim();
      if (!skillClean) continue;
      const skillLower = skillClean.toLowerCase();

      // Check regex or substring match
      const escaped = skillLower.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(`\\b${escaped}\\b`, "i");

      if (regex.test(textToAnalyze) || resumeLower.includes(skillLower)) {
        matchingSkills.push(skillClean);
      } else {
        missingSkills.push(skillClean);
      }
    }

    // Calculate real match score
    let matchScore = 0;
    if (allTargetSkills.length > 0) {
      matchScore = Math.round((matchingSkills.length / allTargetSkills.length) * 100);
    }

    // Additional relevance check: match title keywords in CV
    const titleKeywords = titleLower.split(/\s+/).filter((w) => w.length > 3);
    const matchedTitleKeywords = titleKeywords.filter((kw) => resumeLower.includes(kw));
    if (matchedTitleKeywords.length > 0 && matchingSkills.length > 0) {
      matchScore = Math.min(100, matchScore + 10);
    }

    let aiRecommendation = "Not Recommended (Low Skill Fit)";
    if (matchScore >= 85) aiRecommendation = "Top Tier Hire (Exceptional Fit)";
    else if (matchScore >= 70) aiRecommendation = "Recommended for Interview";
    else if (matchScore >= 40) aiRecommendation = "Consider with Skill Development";

    let executiveSummary = "";
    if (matchScore === 0) {
      executiveSummary = `Candidate ${name} does not match the target skills required for the ${jobTitle} position. None of the ${allTargetSkills.length} key required competencies were identified in the candidate's resume.`;
    } else if (matchScore < 50) {
      executiveSummary = `Candidate ${name} shows limited alignment (${matchScore}%) with the ${jobTitle} role. Found skills: ${matchingSkills.join(", ")}. Missing key requirements: ${missingSkills.slice(0, 3).join(", ")}.`;
    } else {
      executiveSummary = `Candidate ${name} demonstrates a ${matchScore}% ATS match score for the ${jobTitle} role. Strong alignment found in ${matchingSkills.slice(0, 4).join(", ")}.`;
    }

    return NextResponse.json({
      success: true,
      data: {
        candidateName: name,
        jobTitle,
        matchScore,
        matchingSkills,
        missingSkills,
        aiRecommendation,
        executiveSummary,
        parsedAt: new Date().toISOString(),
      },
    });
  } catch (error: any) {
    console.error("AI Parse Error:", error);
    return NextResponse.json({ error: error.message || "Failed to process AI resume parsing" }, { status: 500 });
  }
}
