import * as OTPAuth from "otpauth";
import QRCode from "qrcode";

const ISSUER = "NexaHR";

export function generateSecret() {
  return new OTPAuth.Secret({ size: 20 }).base32;
}

function totp(secret: string, email: string) {
  return new OTPAuth.TOTP({
    issuer: ISSUER,
    label: email,
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret,
  });
}

/** Data URL of a QR code the user scans with Google Authenticator / Authy / 1Password. */
export async function buildEnrollmentQrCode(secret: string, email: string) {
  const uri = totp(secret, email).toString();
  return QRCode.toDataURL(uri);
}

/** Validates a 6-digit code, allowing 1 step of clock drift either side. */
export function verifyCode(secret: string, code: string) {
  const delta = totp(secret, "").validate({ token: code.trim(), window: 1 });
  return delta !== null;
}
