// The phone remote. The phone opens a page from this Mac, and this Mac passes each press to the TV
// (LG Connect API, the pairing of tools/ssap.mjs). Works with Developer Mode off; the Mac has to be awake.
//   node remote/serve.mjs            then on the phone, same Wi-Fi: the address it prints
//   node remote/serve.mjs --check    self-check of the request rules, no network
// Start it from a shell. Started from the Browser pane's launcher (.claude/launch.json) it serves the page but
// macOS keeps it off the home network, so every press answers "can't reach the TV".
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import dgram from "node:dgram";
import assert from "node:assert";
import { connect, TV } from "../tools/ssap.mjs";

const PORT = 8378, MAC = "__TV_MAC_HEX__";   // the TV's network card, for waking it
const KEYS = ["UP", "DOWN", "LEFT", "RIGHT", "ENTER", "BACK", "HOME", "VOLUMEUP", "VOLUMEDOWN", "MUTE"];
// logo file -> webOS app id. Keep in step with LOGOS in app/app.js.
const APPS = { netflix: "netflix", espn: "com.espn.espnplus-prod", youtube: "youtube.leanback.v4", prime: "amazon", peacock: "com.peacock.tv",
  hulu: "hulu", hbomax: "com.wbd.stream", disney: "com.disney.disneyplus-prod", appletv: "com.apple.appletv" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// What a request means, or null for "no". Pure, so --check can test it.
// ponytail: no login. Anyone on the home Wi-Fi can press these buttons, and only these; put a secret in the address if that ever matters.
export function route(method, path, mark) {
  if (method === "GET") return path === "/" ? ["file", "index.html"] : path === "/icon.png" ? ["file", "icon.png"] : path === "/state" ? ["state"]
    : /^\/(fonts|logos|logos-mono)\/[a-z0-9-]+\.(woff2|svg)$/.test(path) ? ["file", "../app" + path] : null;   // the TV page's own fonts and logos
  if (method !== "POST" || mark !== "1") return null;   // a web page from elsewhere can't send this header, so it can't press buttons
  if (path === "/power/on" || path === "/power/off") return ["power", path === "/power/on"];   // the page says which way, so a page that is behind the TV never does the opposite
  const m = /^\/(k|app)\/([\w.-]+)$/.exec(path);
  if (m && m[1] === "k" && KEYS.includes(m[2])) return ["key", m[2]];
  if (m && m[1] === "app" && Object.hasOwn(APPS, m[2])) return ["app", APPS[m[2]]];
  return null;
}

let tv, linking, last = 0, offUntil = 0;   // the open link to the TV, a connect in flight, when the TV last answered, no retry before
const drop = () => { if (tv) tv.close(); tv = undefined; };
function link() {   // an open link that answers, or throws: the TV is off or away
  return linking ??= (async () => {
    // quiet for a while: the TV may have gone off without saying so, so ask it something first
    if (tv && Date.now() - last > 20000) await tv.ask("ssap://audio/getVolume", {}, 1500).then(() => { last = Date.now(); }, drop);
    if (!tv) {
      if (Date.now() < offUntil) throw new Error("the TV is off");   // a burst of presses fails at once instead of queueing up
      const t = await connect(3000).catch((e) => { offUntil = Date.now() + 2000; throw e; });
      t.ws.addEventListener("close", () => { if (tv === t) tv = undefined; });
      tv = t; last = Date.now();
    }
    return tv;
  })().finally(() => { linking = undefined; });
}
async function isOn() {   // on = it answers, and says it is not in standby (a screen saver counts as on)
  try {
    const s = (await (await link()).ask("ssap://com.webos.service.tvpower/power/getPowerState", {}, 1500)).state;
    last = Date.now(); return !/Standby|Suspend|Power Off/.test(s);
  } catch { return false; }
}

const packet = () => Buffer.concat([Buffer.alloc(6, 255), ...Array(16).fill(Buffer.from(MAC, "hex"))]);   // the "magic packet" that switches the TV on over the network
function wake() {
  const s = dgram.createSocket("udp4");
  s.bind(() => { s.setBroadcast(true); s.send(packet(), 9, "255.255.255.255", () => s.send(packet(), 9, TV.replace(/\d+$/, "255"), () => s.close())); });
}
async function power(want) {   // want: true = on, false = off. Gives back whether the TV is on afterwards.
  const on = await isOn();
  if (on && !want) { await tv.ask("ssap://system.launcher/launch", { id: "__ID__.tv" }, 3000).catch(() => {}); await sleep(700); await tv.ask("ssap://system/turnOff"); drop(); offUntil = Date.now() + 4000; return false; }
  for (let i = 0; !on && want && i < 14; i++) { wake(); offUntil = 0; if (await isOn()) return true; await sleep(1000); }
  return on;
}

const TYPES = { html: "text/html; charset=utf-8", png: "image/png", svg: "image/svg+xml", woff2: "font/woff2" };
const json = (res, code, body) => { res.writeHead(code, { "content-type": "application/json", "cache-control": "no-store" }); res.end(JSON.stringify(body)); };
const server = http.createServer(async (req, res) => {
  const r = route(req.method, req.url.split("?")[0], req.headers["x-remote"]);
  if (!r) return json(res, 404, {});
  try {
    if (r[0] === "file") {
      const f = new URL(r[1], import.meta.url);
      if (!fs.existsSync(f)) return json(res, 404, {});
      res.writeHead(200, { "content-type": TYPES[r[1].split(".").pop()], "cache-control": r[1] === "index.html" ? "no-store" : "max-age=86400" });
      return res.end(fs.readFileSync(f));
    }
    if (r[0] === "state") return json(res, 200, { on: await isOn() });
    if (r[0] === "power") return json(res, 200, { on: await power(r[1]) });
    if (r[0] === "app" && !(await power(true))) throw new Error("the TV did not wake up");   // an app also switches the TV on
    const t = await link();
    if (r[0] === "key") await t.button(r[1]); else await t.ask("ssap://system.launcher/launch", { id: r[1] });
    json(res, 200, { on: true });
  } catch (e) { json(res, 503, { on: !!tv, error: e.message }); }
});

if (process.argv[2] === "--check") {
  assert.deepEqual(route("POST", "/k/UP", "1"), ["key", "UP"]);
  assert.equal(route("POST", "/k/UP", undefined), null);                           // no header: some other site's page
  assert.equal(route("GET", "/k/UP", "1"), null);                                  // a link can't press a button
  assert.equal(route("POST", "/k/POWER", "1"), null);                              // not on the list
  assert.deepEqual(route("POST", "/app/netflix", "1"), ["app", "netflix"]);
  assert.deepEqual(route("POST", "/app/hbomax", "1"), ["app", "com.wbd.stream"]);
  assert.equal(route("POST", "/app/constructor", "1"), null);
  assert.equal(route("POST", "/app/com.webos.app.settings", "1"), null);           // only the nine
  assert.deepEqual(route("POST", "/power/on", "1"), ["power", true]);
  assert.deepEqual(route("POST", "/power/off", "1"), ["power", false]);
  assert.equal(route("POST", "/power", "1"), null);                                // no "the other one": the page has to say which way
  assert.deepEqual(route("GET", "/logos/netflix.svg"), ["file", "../app/logos/netflix.svg"]);
  assert.equal(route("GET", "/logos/../../tools/.ssap-key"), null);                // nothing outside fonts and logos
  assert.equal(route("GET", "/fonts/%2e%2e/app.js"), null);
  assert.equal(packet().length, 102); assert.equal(packet().subarray(96).toString("hex"), MAC);   // 6 x ff, then the TV's address 16 times
  const page = fs.readFileSync(new URL("index.html", import.meta.url), "utf8");
  new Function(page.match(/<script>([\s\S]*)<\/script>/)[1]);   // the page's script parses (it is not run)
  // what a spoken sentence means (the page's understand(); only the phone app can listen, the rule lives in the page)
  const understand = new Function(page.match(/function understand\(said\) \{[\s\S]*?\n  \}\n/)[0] + "return understand;")();
  assert.deepEqual(understand("Open Netflix."), { app: "netflix" });
  assert.deepEqual(understand("open HBO Max"), { app: "hbomax" });
  assert.deepEqual(understand("Open Disney+"), { app: "disney" });
  assert.deepEqual(understand("put on the Apple TV app"), { app: "appletv" });
  assert.deepEqual(understand("play YouTube"), { app: "youtube" });
  assert.deepEqual(understand("Turn off the TV"), { power: "off" });
  assert.deepEqual(understand("turn the TV off."), { power: "off" });
  assert.deepEqual(understand("shut down the tv"), { power: "off" });
  assert.deepEqual(understand("TV on"), { power: "on" });
  assert.deepEqual(understand("volume up"), { keys: ["VOLUMEUP", "VOLUMEUP", "VOLUMEUP"] });
  assert.deepEqual(understand("Pause"), { keys: ["PAUSE"] });
  assert.deepEqual(understand("play"), { keys: ["PLAY"] });
  assert.deepEqual(understand("go back"), { keys: ["BACK"] });
  assert.deepEqual(understand("Search for lo-fi beats"), { text: "lo-fi beats" });
  assert.deepEqual(understand("search YouTube for Mr. Beast"), { text: "Mr. Beast", app: "youtube" });
  assert.deepEqual(understand("look up cat videos on YouTube"), { text: "cat videos", app: "youtube" });
  assert.deepEqual(understand("Stranger Things"), { text: "Stranger Things" });           // no command: words for the TV
  assert.deepEqual(understand("open sesame"), { text: "open sesame" });                   // not one of the nine apps
  assert.deepEqual(understand("Finding Nemo"), { text: "Finding Nemo" });
  console.log("check passed");
} else server.listen(PORT, "0.0.0.0", () => {
  const ip = Object.values(os.networkInterfaces()).flat().find((a) => a.family === "IPv4" && !a.internal);
  console.log(`TV remote: http://${ip ? ip.address : "localhost"}:${PORT}  (open it on the phone, same Wi-Fi)`);
});
