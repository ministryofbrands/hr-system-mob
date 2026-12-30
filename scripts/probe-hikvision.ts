import { config } from "dotenv"; config({ path: ".env.local" });
import { hikRequest } from "../lib/hikvision";

async function probe() {
  console.log("--- 1. Testing with fingerNo and fingerType ---");
  const r1 = await hikRequest("POST", "/ISAPI/AccessControl/CaptureFingerPrint?format=json", {
    CaptureFingerPrintCond: {
      fingerNo: 1,
      fingerType: "normalFP"
    }
  });
  console.log("R1:", r1.status, r1.data);

  console.log("--- 2. Testing with fingerNo and cardReaderNo ---");
  const r2 = await hikRequest("POST", "/ISAPI/AccessControl/CaptureFingerPrint?format=json", {
    CaptureFingerPrintCond: {
      fingerNo: 1,
      cardReaderNo: 1
    }
  });
  console.log("R2:", r2.status, r2.data);

  console.log("--- 3. Testing with fingerNo, fingerType, and cardReaderNo ---");
  const r3 = await hikRequest("POST", "/ISAPI/AccessControl/CaptureFingerPrint?format=json", {
    CaptureFingerPrintCond: {
      fingerNo: 1,
      fingerType: "normalFP",
      cardReaderNo: 1
    }
  });
  console.log("R3:", r3.status, r3.data);

  console.log("--- 4. Testing with XML format ---");
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<CaptureFingerPrintCond version="2.0" xmlns="http://www.isapi.org/ver20/XMLSchema">
  <fingerNo>1</fingerNo>
  <fingerType>normalFP</fingerType>
</CaptureFingerPrintCond>`;
  const r4 = await hikRequest("POST", "/ISAPI/AccessControl/CaptureFingerPrint", xml);
  console.log("R4:", r4.status, r4.data);
}

probe().catch(console.error);
