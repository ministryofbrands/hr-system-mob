import { describe, it, expect } from "vitest";

function filterCandidatesByAtsScore(
  candidates: Array<{ name: string; ats_match_score?: number }>,
  threshold: "all" | "80" | "60" | "below60"
) {
  if (threshold === "80") return candidates.filter((c) => (c.ats_match_score || 0) >= 80);
  if (threshold === "60") return candidates.filter((c) => (c.ats_match_score || 0) >= 60 && (c.ats_match_score || 0) < 80);
  if (threshold === "below60") return candidates.filter((c) => (c.ats_match_score || 0) < 60);
  return candidates;
}

function rankCandidatesByScore(candidates: Array<{ name: string; ats_match_score?: number }>) {
  return [...candidates].sort((a, b) => (b.ats_match_score || 0) - (a.ats_match_score || 0));
}

describe("ATS Resume Match Scoring & Filtering", () => {
  const sampleCandidates = [
    { name: "Alice Developer", ats_match_score: 95 },
    { name: "Bob Accountant", ats_match_score: 65 },
    { name: "Charlie Junior", ats_match_score: 45 },
    { name: "Diana Senior Lead", ats_match_score: 88 },
  ];

  it("filters top fit candidates with 80%+ match score", () => {
    const topFit = filterCandidatesByAtsScore(sampleCandidates, "80");
    expect(topFit).toHaveLength(2);
    expect(topFit.map((c) => c.name)).toEqual(["Alice Developer", "Diana Senior Lead"]);
  });

  it("filters strong match candidates between 60% and 79%", () => {
    const strongMatch = filterCandidatesByAtsScore(sampleCandidates, "60");
    expect(strongMatch).toHaveLength(1);
    expect(strongMatch[0].name).toBe("Bob Accountant");
  });

  it("filters low match candidates below 60%", () => {
    const lowMatch = filterCandidatesByAtsScore(sampleCandidates, "below60");
    expect(lowMatch).toHaveLength(1);
    expect(lowMatch[0].name).toBe("Charlie Junior");
  });

  it("ranks candidates in descending order of ATS match score", () => {
    const ranked = rankCandidatesByScore(sampleCandidates);
    expect(ranked.map((c) => c.ats_match_score)).toEqual([95, 88, 65, 45]);
  });
});
