// A stand-in TV for checks: enough of the LG Connect API (wss on port 3001) to pair, answer, and write down what it was asked.
// So the phone app and the relay can be tried end to end without touching the real TV.
//   node tools/faketv.mjs [app id in front] [typing]      one line on stdout per thing it was asked to DO (reads are not printed)
//   e.g. node tools/faketv.mjs youtube.leanback.v4          YouTube is open, no text box
//        node tools/faketv.mjs com.webos.app.voice typing   a text box is waiting for typing
// Point the code under test at it: TV_HOST=127.0.0.1 (ios/check.sh), SIMCTL_CHILD_TV_HOST=127.0.0.1 (simulator), TV_IP=127.0.0.1 (tools/ssap.mjs).
import https from "node:https";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

const [front = "__ID__.tv", typing] = process.argv.slice(2);
const READS = { "ssap://com.webos.service.tvpower/power/getPowerState": { state: "Active" }, "ssap://audio/getVolume": { volume: 10 },
  "ssap://com.webos.applicationManager/getForegroundAppInfo": { appId: front },
  "ssap://com.webos.service.networkinput/getPointerInputSocket": { socketPath: "wss://127.0.0.1:3001/pointer" } };

function heard(text, say, url) {
  if (url === "/pointer") return console.log("key " + (/name:(\w+)/.exec(text) || [])[1]);   // "type:button\nname:UP\n\n"
  const m = JSON.parse(text), answer = (payload, type = "response") => say({ type, id: m.id, payload: { returnValue: true, ...payload } });
  // hands back the key it was shown: a made-up one would be kept by the code under test, and the real TV would then ask "allow?" again
  if (m.type === "register") return answer({ "client-key": m.payload["client-key"] || "fake" }, "registered");
  if (m.type === "subscribe") { answer({ subscribed: true }); if (typing) answer({ currentWidget: { focus: true, contentType: "text" }, focusChanged: true }); return; }
  if (READS[m.uri]) return answer(READS[m.uri]);
  console.log(m.uri + " " + JSON.stringify(m.payload));
  answer({});
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "faketv-"));   // the real TV signs its own certificate too
execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", dir + "/k", "-out", dir + "/c", "-days", "2", "-subj", "/CN=faketv"], { stdio: "ignore" });
const server = https.createServer({ key: fs.readFileSync(dir + "/k"), cert: fs.readFileSync(dir + "/c") });
// ponytail: a WebSocket server by hand (text frames under 64 KB, no fragments), because Node ships only the client. Use the "ws" package if this ever has to do more.
server.on("upgrade", (req, sock) => {
  const accept = crypto.createHash("sha1").update(req.headers["sec-websocket-key"] + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
  sock.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + accept + "\r\n\r\n");
  const say = (o) => { const b = Buffer.from(JSON.stringify(o)); sock.write(Buffer.concat([b.length < 126 ? Buffer.from([0x81, b.length]) : Buffer.from([0x81, 126, b.length >> 8, b.length & 255]), b])); };
  let buf = Buffer.alloc(0);
  sock.on("error", () => {});
  sock.on("data", (d) => {
    buf = Buffer.concat([buf, d]);
    for (;;) {
      if (buf.length < 2) return;
      let len = buf[1] & 127, at = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); at = 4; }
      if (buf.length < at + 4 + len) return;   // a client always masks: 4 more bytes
      const mask = buf.subarray(at, at + 4), body = Buffer.from(buf.subarray(at + 4, at + 4 + len)), op = buf[0] & 15;
      for (let i = 0; i < len; i++) body[i] ^= mask[i & 3];
      buf = buf.subarray(at + 4 + len);
      if (op === 8) return sock.end();
      if (op === 1) heard(body.toString(), say, req.url);
    }
  });
});
server.listen(3001, "127.0.0.1", () => console.error("fake TV on wss://127.0.0.1:3001, in front: " + front + (typing ? ", a text box is waiting" : "")));
