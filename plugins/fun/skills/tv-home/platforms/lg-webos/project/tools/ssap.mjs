// Usage: node tools/ssap.mjs <ssap-uri> [jsonPayload]
//        node tools/ssap.mjs key <BUTTON>...   (e.g. ENTER RIGHT HOME BACK)
// Talks to the TV's LG Connect API (wss :3001). First run shows an "allow" prompt on the TV;
// the client key is saved to tools/.ssap-key so later runs are silent.
// Also a module: connect() gives {ask, button, close, ws}. remote/serve.mjs keeps one open for the phone remote.
import fs from "node:fs";
import { fileURLToPath } from "node:url";
process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0"; // TV uses a self-signed cert
export const TV = process.env.TV_IP || "__TV_IP__";
const keyFile = new URL(".ssap-key", import.meta.url);

export function connect(timeout = 60000) {   // 60 s leaves time to accept the prompt on the TV
  return new Promise((resolve, reject) => {
    const key = fs.existsSync(keyFile) ? fs.readFileSync(keyFile, "utf8").trim() : undefined;
    const ws = new WebSocket(`wss://${TV}:3001`), waiting = new Map();
    let n = 0, pointer, over;
    const fail = (why) => { if (over) return; over = true; clearTimeout(timer); ws.close(); reject(new Error(why)); };   // once: close() itself fires onerror
    const timer = setTimeout(() => fail("timeout (is the TV on? accept the prompt on the TV?)"), timeout);
    const ask = (uri, payload = {}, ms = 10000) => new Promise((res, rej) => {
      const id = "q" + ++n, t = setTimeout(() => { waiting.delete(id); rej(new Error("no answer from the TV")); }, ms);
      waiting.set(id, (m) => { clearTimeout(t); m.type === "error" ? rej(new Error(m.error || "the TV said no")) : res(m.payload); });
      ws.send(JSON.stringify({ type: "request", id, uri, payload }));
    });
    const button = async (name) => {   // a remote key; the socket for keys opens on first use and stays open
      pointer ??= ask("ssap://com.webos.service.networkinput/getPointerInputSocket").then((p) => new Promise((res, rej) => {
        const s = new WebSocket(p.socketPath);
        s.onopen = () => res(s); s.onerror = () => rej(new Error("no key socket")); s.onclose = () => { pointer = undefined; };
      })).catch((e) => { pointer = undefined; throw e; });
      (await pointer).send(`type:button\nname:${name}\n\n`);
    };
    ws.onopen = () => ws.send(JSON.stringify({ type: "register", id: "reg", payload: {
      "client-key": key, pairingType: "PROMPT", manifest: { manifestVersion: 1, appVersion: "1.0",
      signed: { appId: "__ID__.tvtools", vendorId: "__VENDOR__", created: "20261119", localizedAppNames: { "": "__NAME__ TV tools" },
        localizedVendorNames: { "": "__NAME__" }, permissions: [], serial: "1" },
      permissions: ["LAUNCH", "LAUNCH_WEBAPP", "APP_TO_APP", "CONTROL_AUDIO", "READ_INSTALLED_APPS", "READ_RUNNING_APPS", "READ_CURRENT_CHANNEL", "CONTROL_INPUT_MEDIA_PLAYBACK", "CONTROL_POWER", "READ_TV_CURRENT_TIME", "CONTROL_INPUT_TEXT", "CONTROL_MOUSE_AND_KEYBOARD", "READ_INPUT_DEVICE_LIST", "CONTROL_DISPLAY"],
      signatures: [] } } }));
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.id === "reg" && m.type === "registered") {
        clearTimeout(timer); fs.writeFileSync(keyFile, m.payload["client-key"]);
        resolve({ ask, button, ws, close: () => { ws.close(); if (pointer) pointer.then((s) => s.close(), () => {}); } });
      } else if (m.id === "reg" && m.type === "error") fail(m.error);
      else if (waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); }
    };
    ws.onerror = (e) => fail("can't reach the TV " + (e.message || ""));
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [uri, payload = "{}"] = process.argv.slice(2);
  try {
    const tv = await connect();
    if (uri === "key") for (const b of process.argv.slice(3)) { await tv.button(b); await new Promise((r) => setTimeout(r, 400)); }
    else if (uri) console.log(JSON.stringify(await tv.ask(uri, JSON.parse(payload)), null, 1));
    tv.close(); process.exit(0);
  } catch (e) { console.error(e.message); process.exit(1); }
}
