// Checks the homepage's TV wiring without a TV: loads app/index.html in headless Chrome with a stand-in for the
// TV's service bus, presses keys, and looks at what the page asked the TV to launch. Usage: node tools/check.mjs
import { spawn } from "node:child_process";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const names = JSON.parse("[" + fs.readFileSync(path.join(root, "app/app.js"), "utf8").match(/var NAMES = \[([\s\S]*?)\];/)[1] + "]");
const longest = names.reduce((a, n, i) => (n.length > names[a].length ? i : a), 0);   // the day with the longest name
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".png": "image/png", ".svg": "image/svg+xml" };
const server = http.createServer((req, res) => {
  const f = path.join(root, "app", decodeURIComponent(req.url.split("?")[0]));
  fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); res.end(); } else { res.writeHead(200, { "content-type": types[path.extname(f)] || "application/octet-stream" }); res.end(d); } });
}).listen(0);
const dbg = 9600 + Math.floor(Math.random() * 100);
const chrome = spawn(process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", `--remote-debugging-port=${dbg}`,
  `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), "tvcheck-"))}`, "--window-size=1920,1080", "--no-first-run", "about:blank"], { stdio: "ignore" });
let target;
for (let i = 0; i < 50 && !target; i++) {
  try { target = (await (await fetch(`http://127.0.0.1:${dbg}/json/list`)).json()).find((t) => t.type === "page"); } catch {}
  if (!target) await new Promise((r) => setTimeout(r, 200));
}
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const waiting = new Map(), errors = [];
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m.result); waiting.delete(m.id); }
};
const send = (method, params = {}) => new Promise((res) => { const n = ++id; waiting.set(n, res); ws.send(JSON.stringify({ id: n, method, params })); });
const js = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true })).result.value;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

await send("Page.enable"); await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
await send("Emulation.setFocusEmulationEnabled", { enabled: true });
await send("Page.addScriptToEvaluateOnNewDocument", { source: `
  window.__calls = [];
  window.PalmServiceBridge = function () {
    var self = this;
    this.call = function (uri, payload) {
      window.__calls.push(uri + " " + payload);
      var r = {returnValue: true};
      if (/getAllInputStatus/.test(uri)) r.devices = [{id: "HDMI_1", label: "HDMI 1", appId: "com.webos.app.hdmi1", hdmiPlugIn: true, connected: true}, {id: "HDMI_2", label: "HDMI 2", appId: "com.webos.app.hdmi2", hdmiPlugIn: false, connected: true}];
      setTimeout(function () { if (self.onservicecallback) self.onservicecallback(JSON.stringify(r)); }, 5);
    };
  };
  window.__xhr = 0;
  window.XMLHttpRequest = function () { window.__xhr++; this.open = function () {}; this.send = function () {}; };` });
await send("Page.navigate", { url: `http://127.0.0.1:${server.address().port}/index.html?day=1` });
await wait(1500);

const CODES = { Left: 37, Up: 38, Right: 39, Down: 40, Enter: 13, Back: 461 };
for (let d = 0; d <= 9; d++) CODES[String(d)] = 48 + d;
async function press(...names) {
  for (const name of names) {
    const p = { windowsVirtualKeyCode: CODES[name], nativeVirtualKeyCode: CODES[name], key: String(name) };
    await send("Input.dispatchKeyEvent", { type: "keyDown", ...p, ...(name === "Enter" ? { text: "\r" } : {}) });
    await send("Input.dispatchKeyEvent", { type: "keyUp", ...p });
    await wait(150);
  }
}
const last = async () => (await js("window.__calls[window.__calls.length - 1]")) || "";
const who = () => js("window.__who()");
async function until(k, name) { for (let i = 0; i < 12 && (await who()) !== name; i++) await press(k); }
const saved = async () => JSON.parse((await js("localStorage.getItem('tv.settings')")) || "null") || {};
let failed = 0;
function check(what, ok, got) { if (!ok) failed++; console.log((ok ? "ok   " : "FAIL ") + what + (ok ? "" : "\n     got: " + got)); }

// Rows: the dock (nine apps), then the pills (HDMI 1, HDMI 2, Settings), then the Settings sheet. No shows.
const APPS = [["Netflix", "netflix"], ["ESPN", "com.espn.espnplus-prod"], ["YouTube", "youtube.leanback.v4"], ["Prime Video", "amazon"], ["Peacock", "com.peacock.tv"],
  ["Hulu", "hulu"], ["HBO Max", "com.wbd.stream"], ["Disney+", "com.disney.disneyplus-prod"], ["Apple TV", "com.apple.appletv"]];
const first = await js("window.__calls.join('\\n')");
check("starts the helper", /"id":"__ID__.tv.homekey"/.test(first), first);
check("asks the TV for its inputs", /getAllInputStatus/.test(first), first);
check("no show element exists", (await js("document.querySelectorAll('#card, .show, .pic, .label, #bg img, .sub, .title').length")) === 0 && !/continue watching/i.test(await js("document.body.innerText")), await js("document.body.innerText"));
check("the page never asks the helper for shows", (await js("window.__xhr")) === 0, await js("window.__xhr"));
check("the lens starts on the first app", (await who()) === "Netflix", await who());
check("one pill per input, and Settings", (await js("Array.prototype.map.call(document.querySelectorAll('#ground .word'), function (w) { return w.textContent + (w.className.indexOf('dead') > -1 ? '*' : ''); }).join(',')")) === "HDMI 1,HDMI 2*,Settings", await js("document.querySelector('.words').textContent"));
check("nine apps in the dock", (await js("document.querySelectorAll('#ground .logo').length")) === 9, await js("document.querySelectorAll('#ground .logo').length"));

// the greeting: the name first, at 30% of the "Welcome." under it
const g = JSON.parse(await js(`JSON.stringify((function () { var h = document.querySelector('#ground .hello'), r = document.querySelector('#ground .rest'), a = getComputedStyle(h), b = getComputedStyle(r);
  return {hello: h.textContent, rest: r.textContent, hs: parseFloat(a.fontSize), rs: parseFloat(b.fontSize), hf: a.fontFamily, rf: b.fontFamily, hw: a.fontWeight, rw: b.fontWeight, hi: a.fontStyle,
    order: [].map.call(document.querySelector('#ground .hero').children, function (e) { return e.className; }).join(' '),
    marks: document.querySelectorAll('.hero em, .hero b, .hero i, .hero strong').length, fonts: [document.fonts.check('210px "Instrument Serif"'), document.fonts.check('500 63px Geist')]}; })())`));
check("the greeting: the name, then Welcome, then the note", g.order === "rest hello note" && g.hello === "Welcome." && g.rest === "My little peanut," && g.marks === 0, JSON.stringify(g));
check("the name is 30% of Welcome", Math.abs(g.rs / g.hs - 0.3) < 0.001, g.rs + " / " + g.hs);
check("Welcome is Instrument Serif 400, the name Geist 500, nothing italic", /Instrument Serif/.test(g.hf) && g.hw === "400" && g.hi === "normal" && /Geist/.test(g.rf) && g.rw === "500" && g.fonts.every(Boolean), JSON.stringify(g));
check("the default note is 'This is the TV.'", (await js("document.querySelector('#ground .note').textContent")) === "This is the TV.", await js("document.querySelector('#ground .note').textContent"));

// number keys: 1 to 9 open the nine apps, 0 switches to the first live input
for (let i = 0; i < 9; i++) {
  await press(String(i + 1));
  check(`${i + 1} opens ${APPS[i][0]}`, new RegExp(`launch \\{"id":"${APPS[i][1].replace(/\./g, "\\.")}"\\}$`).test(await last()) && (await who()) === APPS[i][0] + " (opening)", (await last()) + " / " + (await who()));
  await press("Back");
}
await press("0");
check("0 switches to the first live input", /"id":"com\.webos\.app\.hdmi1"/.test(await last()) && (await who()) === "HDMI 1 (opening)", (await last()) + " / " + (await who()));
await press("Back", "1", "Back");   // back on the first app

await press("Enter");
check("OK on Netflix opens it and the lens says so", /launch \{"id":"netflix"\}$/.test(await last()) && (await who()) === "Netflix (opening)" && (await js("document.querySelector('#msg span').textContent")) === "Opening…", (await last()) + " / " + (await who()));
await press("Right", "Down");
check("keys do nothing while it is opening", (await who()) === "Netflix (opening)", await who());
await press("Back");
check("Back cancels the opening", (await who()) === "Netflix", await who());
await press("Right", "Right", "Down");
check("Down goes to the pills", ["HDMI 1", "HDMI 2", "Settings"].includes(await who()), await who());
await press("Up");
check("Up goes back to the dock", APPS.map((a) => a[0]).includes(await who()), await who());
await press("Down", "Left", "Left", "Left", "Right");   // the pills: to the first, then the second
check("a dim input can still be picked", (await who()) === "HDMI 2", await who());
await press("Enter");
check("OK on a dim input still switches to it", /"id":"com\.webos\.app\.hdmi2"/.test(await last()), await last());
await press("Back");

// the page coming back (visibilitychange) puts the lens on the first app again
await press("Right");
await js("document.dispatchEvent(new Event('visibilitychange'))");
await wait(300);
check("the lens returns to the first app when the page comes back", (await who()) === "Netflix", await who());

// pointer: hovering selects, a click opens
const mid = await js("(function () { var r = document.querySelectorAll('#ground .logo')[1].getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()");
const second = await js("document.querySelectorAll('#ground .logo')[1].alt");   // last used comes first, so the second logo is not always ESPN
await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: mid[0], y: mid[1] });
await wait(150);
check("pointing at a logo selects it", (await who()) === second, await who());
await send("Input.dispatchMouseEvent", { type: "mousePressed", x: mid[0], y: mid[1], button: "left", clickCount: 1 });
await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: mid[0], y: mid[1], button: "left", clickCount: 1 });
await wait(150);
check("clicking it opens that app", /"id":"/.test(await last()) && (await who()) === second + " (opening)", await last());
await press("Back");

// Settings
await press("Down");
await until("Right", "Settings");
check("the pills end with Settings", (await who()) === "Settings", await who());
await press("Enter");
await wait(500);
check("OK on Settings opens the sheet", (await who()) === "Appearance" && (await js("getComputedStyle(document.getElementById('sheet')).visibility")) === "visible" && Number(await js("document.getElementById('sheet').style.opacity")) > 0.9, await who());
check("the sheet has ten rows", (await js("document.querySelectorAll('#ground .srow').length")) === 10, await js("document.querySelectorAll('#ground .srow').length"));
check("number keys do nothing while the sheet is open", await (async () => { const n = (await js("window.__calls.length")); await press("3"); return n === (await js("window.__calls.length")) && (await who()) === "Appearance"; })(), await who());
await press("Right");
check("Right changes Appearance and it is saved", (await saved()).mode === "day", JSON.stringify(await saved()));
await press("Left", "Left");
check("Left changes it back (Auto, then Night)", (await saved()).mode === "night", JSON.stringify(await saved()));
await press("Down", "Right", "Right");
check("Right moves the day colour and it is saved", (await saved()).day?.h === 42, JSON.stringify(await saved()));
await press("Down", "Down", "Down", "Down", "Down", "Down");
check("Down walks the rows to Glass blur", (await who()) === "Glass blur", await who());
check("blur is on to begin with", !(await js("document.documentElement.classList.contains('noblur')")) && (await saved()).blur === true, JSON.stringify(await saved()));
await press("Right");
check("Glass blur Off sets the class on <html>", await js("document.documentElement.classList.contains('noblur')"), await js("document.documentElement.className"));
check("and it is saved", (await saved()).blur === false, JSON.stringify(await saved()));
check("no panel has a backdrop-filter then", (await js("['tray','sheet','win'].every(function (i) { var s = getComputedStyle(document.getElementById(i)); return (s.backdropFilter || s.webkitBackdropFilter || 'none') === 'none'; })")), "some panel still blurs");
await press("Left");
check("Glass blur On takes the class off", !(await js("document.documentElement.classList.contains('noblur')")) && (await saved()).blur === true, await js("document.documentElement.className"));
await press("Down");
check("Edit note comes after Glass blur", (await who()) === "Edit note", await who());
await press("Enter");
check("OK on Edit note opens the editor (80 characters at most)", (await js("document.getElementById('editor').open")) && (await js("document.getElementById('text').maxLength")) === 80, "closed");
await js("document.getElementById('text').value = 'Hello there'");
await press("Down", "Enter");
check("Save keeps the note", (await js("localStorage.getItem('message')")) === "Hello there" && (await js("document.querySelector('#ground .note').textContent")) === "Hello there" && !(await js("document.getElementById('editor').open")), await js("localStorage.getItem('message')"));
await press("Enter");
await press("Back");
check("Back closes the editor", !(await js("document.getElementById('editor').open")), "still open");
await press("Down", "Enter");
check("OK on LG Home opens LG's home", /"id":"com\.webos\.app\.home"/.test(await last()), await last());
await press("Back");
await wait(500);
check("Back cancels it, the sheet stays", (await who()) === "LG Home" && Number(await js("document.getElementById('sheet').style.opacity")) > 0.9, await who());
await press("Back");
await wait(500);
check("Back closes the sheet, the lens returns to Settings", (await who()) === "Settings" && (await js("getComputedStyle(document.getElementById('sheet')).visibility")) === "hidden", await who());

// the old default note counts as not set; a stored new note stays
await js("localStorage.setItem('message', 'Make yourself at home.')");
await send("Page.navigate", { url: `http://127.0.0.1:${server.address().port}/index.html?day=1` });
await wait(1200);
check("a stored 'Make yourself at home.' shows the new default", (await js("document.querySelector('#ground .note').textContent")) === "This is the TV.", await js("document.querySelector('#ground .note').textContent"));

// the longest greeting still fits: only the name shrinks
await send("Page.navigate", { url: `http://127.0.0.1:${server.address().port}/index.html?day=${longest}` });
await wait(1200);
const lg = JSON.parse(await js(`JSON.stringify((function () { var h = document.querySelector('#ground .hello'), r = document.querySelector('#ground .rest'), b = r.getBoundingClientRect(); return {text: r.textContent, right: b.right, rs: parseFloat(getComputedStyle(r).fontSize), hs: parseFloat(getComputedStyle(h).fontSize)}; })())`));
check("the longest name fits on screen (only the name shrinks)", lg.right <= 1920 - 110 && lg.hs === 210 && lg.rs <= 63 && lg.rs >= 24, JSON.stringify(lg));
// the idle view: the time, then the stone dial (hour stone lit, the shaft at the minute), then the time again
await send("Page.navigate", { url: `http://127.0.0.1:${server.address().port}/index.html?day=1&idle=1&text=1&dial=2` });
await wait(700);
const idleCls = () => js("document.getElementById('idle').className");
check("idle shows the time", /\bon\b/.test(await idleCls()) && /^\d{1,2}:\d\d$/.test(await js("document.getElementById('idle-time').textContent")), await idleCls());
await wait(1300);
check("then the stone dial, the hour's stone lit", /\bdial\b/.test(await idleCls()) && (await js("document.querySelectorAll('#stones .st.lit').length")) === 1
  && (await js("document.querySelector('#stones .st.lit').id")) === "st" + (new Date().getHours() % 12), await idleCls());
check("the shaft points at the minute", /rotate\(-?\d+(\.\d+)?deg\)/.test(await js("document.getElementById('sun').style.transform")), await js("document.getElementById('sun').style.transform"));
for (let i = 0; i < 40 && /\bdial\b/.test(await idleCls()); i++) await wait(200);
check("and back to the time", !/\bdial\b/.test(await idleCls()), await idleCls());
await send("Input.dispatchKeyEvent", { type: "rawKeyDown", windowsVirtualKeyCode: 39, nativeVirtualKeyCode: 39, key: "ArrowRight" });
await wait(100);
check("a key wakes the page", !/\bon\b/.test(await idleCls()), await idleCls());
check("no page errors", !errors.length, errors.join("\n"));

ws.close(); chrome.kill(); server.close();
console.log(failed ? failed + " FAILED" : "all passed");
process.exit(failed ? 1 : 0);

