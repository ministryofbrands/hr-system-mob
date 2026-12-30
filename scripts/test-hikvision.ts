import { config } from "dotenv"; config({ path: ".env.local" });
import { deviceInfo, captureFingerprint, upsertDeviceUser } from "../lib/hikvision";

async function test() {
  console.log("1. Testing upsert user on device for employeeNo 1003...");
  const userRes = await upsertDeviceUser("1003", "Test Employee", "2035-12-31");
  console.log("upsertDeviceUser result:", userRes);

  console.log("2. Testing captureFingerprint...");
  // Let's see if the device accepts /ISAPI/AccessControl/CaptureFingerPrint
  const capRes = await captureFingerprint(1);
  console.log("captureFingerprint result:", capRes);
}

test().catch(console.error);
