import { describe, it, expect } from "vitest";
import { checkPasswordStrength, generateStrongPassword, PASSWORD_RULES_TEXT } from "@/lib/password-policy";

describe("checkPasswordStrength", () => {
  it("exports a human-readable rules text", () => {
    expect(PASSWORD_RULES_TEXT).toContain("10");
    expect(typeof PASSWORD_RULES_TEXT).toBe("string");
  });

  describe("length rules", () => {
    it("rejects passwords shorter than 10 characters", () => {
      expect(checkPasswordStrength("Abc123!")).toMatchObject({ ok: false });
      expect(checkPasswordStrength("Ab1")).toMatchObject({ ok: false });
    });

    it("accepts passwords exactly 10 characters long (if other rules met)", () => {
      expect(checkPasswordStrength("Abcdefg123")).toMatchObject({ ok: true });
    });

    it("rejects passwords longer than 128 characters", () => {
      const tooLong = "Aa1" + "x".repeat(130);
      expect(checkPasswordStrength(tooLong)).toMatchObject({ ok: false });
    });

    it("accepts passwords exactly 128 characters long", () => {
      const exact = "Aa1" + "x".repeat(125);
      expect(checkPasswordStrength(exact)).toMatchObject({ ok: true });
    });
  });

  describe("character variety rules", () => {
    it("rejects passwords with no uppercase letter", () => {
      const result = checkPasswordStrength("alllowercase123");
      expect(result.ok).toBe(false);
      expect(result.message).toContain("uppercase");
    });

    it("rejects passwords with no lowercase letter", () => {
      const result = checkPasswordStrength("ALLUPPERCASE123");
      expect(result.ok).toBe(false);
      expect(result.message).toContain("lowercase");
    });

    it("rejects passwords with no number", () => {
      const result = checkPasswordStrength("NoNumbersHere!");
      expect(result.ok).toBe(false);
      expect(result.message).toContain("number");
    });

    it("accepts a password with upper, lower, and number", () => {
      expect(checkPasswordStrength("SecurePass1")).toMatchObject({ ok: true });
    });

    it("accepts passwords with special characters", () => {
      expect(checkPasswordStrength("Secure@Pass1!")).toMatchObject({ ok: true });
    });
  });

  describe("common password blocklist", () => {
    it("rejects 'password123'", () => {
      expect(checkPasswordStrength("password123")).toMatchObject({ ok: false });
    });

    it("rejects 'Admin1234' (case-insensitive check)", () => {
      expect(checkPasswordStrength("Admin1234")).toMatchObject({ ok: false });
    });

    it("does NOT reject passwords that are close but not on the blocklist", () => {
      expect(checkPasswordStrength("Admin12345x")).toMatchObject({ ok: true });
    });
  });

  describe("edge cases", () => {
    it("returns ok: true for a clearly strong password", () => {
      expect(checkPasswordStrength("NexaHR@2025!")).toMatchObject({ ok: true });
    });

    it("returns ok: true for the developer admin password format", () => {
      expect(checkPasswordStrength("Dsuperadmin1234")).toMatchObject({ ok: true });
    });

    it("returns { ok: false } object (never throws)", () => {
      expect(() => checkPasswordStrength("")).not.toThrow();
      expect(() => checkPasswordStrength("a")).not.toThrow();
    });
  });
});

describe("generateStrongPassword", () => {
  it("generates a password that always satisfies checkPasswordStrength", () => {
    for (let i = 0; i < 25; i++) {
      const pwd = generateStrongPassword();
      const check = checkPasswordStrength(pwd);
      expect(check.ok).toBe(true);
      expect(pwd.length).toBeGreaterThanOrEqual(12);
    }
  });

  it("produces unique randomized passwords across multiple generations", () => {
    const set = new Set<string>();
    for (let i = 0; i < 50; i++) {
      const pwd = generateStrongPassword();
      set.add(pwd);
    }
    expect(set.size).toBe(50);
  });

  it("supports custom length", () => {
    const pwd = generateStrongPassword(16);
    expect(pwd.length).toBe(16);
    expect(checkPasswordStrength(pwd).ok).toBe(true);
  });
});
