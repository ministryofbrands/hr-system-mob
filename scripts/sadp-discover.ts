import dgram from "dgram";
import crypto from "crypto";

const client = dgram.createSocket("udp4");
const sadpInquiry = `<?xml version="1.0" encoding="utf-8"?><Probe><Uuid>${crypto.randomUUID()}</Uuid><Types>inquiry</Types></Probe>`;

let found = false;

client.on("message", (msg, rinfo) => {
  found = true;
  console.log(`\n=== DISCOVERED DEVICE from ${rinfo.address} ===`);
  console.log(msg.toString());
});

client.bind(0, () => {
  client.setBroadcast(true);
  console.log("Sending Hikvision SADP discovery broadcast...");
  client.send(sadpInquiry, 37020, "255.255.255.255");
  client.send(sadpInquiry, 37020, "239.255.255.250");
  client.send(sadpInquiry, 37020, "192.168.8.255");
});

setTimeout(() => {
  if (!found) {
    console.log("No SADP response received after 3.5 seconds.");
  }
  client.close();
  process.exit(0);
}, 3500);
