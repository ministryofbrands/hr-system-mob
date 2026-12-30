import { describe, it, expect } from "vitest";
import { generateApprovalToken, hashToken } from "@/lib/token-service";
import { encryptSecret, decryptSecret, maskCredential, formatPhoneNumber } from "@/lib/whatsapp-service";
import { HIGH_RISK_REQUEST_TYPES } from "@/lib/approval-service";

describe("WhatsApp Approval Workflow — Token Engine", () => {
  it("generates cryptographically secure approval tokens with SHA-256 hashes", () => {
    const { rawToken, tokenHash } = generateApprovalToken();

    expect(typeof rawToken).toBe("string");
    expect(rawToken.length).toBeGreaterThanOrEqual(40);
    expect(typeof tokenHash).toBe("string");
    expect(tokenHash.length).toBe(64); // SHA-256 hex string length

    // Hashing rawToken again should match tokenHash exactly
    const rehashed = hashToken(rawToken);
    expect(rehashed).toBe(tokenHash);
  });

  it("produces non-colliding randomized tokens across consecutive generations", () => {
    const rawTokens = new Set<string>();
    const tokenHashes = new Set<string>();

    for (let i = 0; i < 50; i++) {
      const { rawToken, tokenHash } = generateApprovalToken();
      expect(rawTokens.has(rawToken)).toBe(false);
      expect(tokenHashes.has(tokenHash)).toBe(false);
      rawTokens.add(rawToken);
      tokenHashes.add(tokenHash);
    }
  });
});

describe("WhatsApp Service — Encryption & Credential Security", () => {
  it("encrypts and decrypts Meta access tokens using AES-256-GCM roundtrip", () => {
    const plainToken = "EAAG1234567890SecretSystemTokenForWhatsAppApi";
    const encrypted = encryptSecret(plainToken);

    expect(encrypted.startsWith("enc_")).toBe(true);
    expect(encrypted).not.toContain(plainToken);

    const decrypted = decryptSecret(encrypted);
    expect(decrypted).toBe(plainToken);
  });

  it("handles empty or null credentials safely without throwing", () => {
    expect(encryptSecret("")).toBe("");
    expect(decryptSecret("")).toBe("");
    expect(decryptSecret("invalid_non_encrypted_string")).toBe("invalid_non_encrypted_string");
  });

  it("masks access tokens for UI display to prevent credential exposure", () => {
    expect(maskCredential("EAAG1234567890MetaToken")).toBe("EAAG...oken");
    expect(maskCredential("short")).toBe("********");
    expect(maskCredential("")).toBe("");
  });

  it("formats Sri Lanka and international phone numbers into Meta Graph API standard", () => {
    expect(formatPhoneNumber("0771234567")).toBe("94771234567");
    expect(formatPhoneNumber("+94 77 123 4567")).toBe("94771234567");
    expect(formatPhoneNumber("94771234567")).toBe("94771234567");
  });
});

describe("Approval Workflow — High-Risk Security Rules", () => {
  it("includes sensitive payroll, salary, bank account, termination, and tax in high-risk categories", () => {
    expect(HIGH_RISK_REQUEST_TYPES).toContain("payroll_approval");
    expect(HIGH_RISK_REQUEST_TYPES).toContain("salary_change");
    expect(HIGH_RISK_REQUEST_TYPES).toContain("bank_account_change");
    expect(HIGH_RISK_REQUEST_TYPES).toContain("employee_termination");
    expect(HIGH_RISK_REQUEST_TYPES).toContain("tax_information");
  });
});
