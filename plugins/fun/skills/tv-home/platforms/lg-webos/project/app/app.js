// This is the TV: the homepage (round 10 look; style.css). A still colour field made from the Settings colours, the
// day's name over a big "Welcome.", a slim glass dock with nine app logos, pills for the inputs and Settings,
// a Settings sheet. The page is drawn twice in the same place: on the field (white type, every mark in white) and as it
// looks in the lens (ink type, real colours, a touch bigger). The lens is glass and a window onto the second drawing; a
// key press moves it (four edge springs). Nothing moves by itself: the drawing loop only runs while a spring is moving.
// Preview on a desktop: index.html?demo=1 (&day=1 picks the greeting, &step=1 freezes the clock for recordings and
// keeps the settings out of localStorage, &bench=1 plays a fixed set of moves and reports frame times).
// ES5 on purpose: the TV runs Chromium 87.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var sys = window.webOSSystem || window.PalmSystem;
  var q = {};
  location.search.slice(1).split("&").forEach(function (kv) { if (kv) q[kv.split("=")[0]] = kv.split("=")[1] || "1"; });
  var DEMO = !!q.demo, STEP = !!q.step && q.step !== "0";

  var DOCK_R = 1810, X0 = 112, GAP = 60, ROW_C = 900, LOGO_K = 1.3;   // LOGO_K: logos 30% bigger (his ask, 28 Nov)
  var SB = 2, SROW = 74, PITCH = 79, STOP = 168;   // first sheet row (index), sheet row height, row pitch, first sheet row top
  var FAST = 34, SLOW = 19;   // edge that reaches out / edge that lets go (rad/s, critically damped: no bounce)
  var LENS = 1.05;            // how much bigger things look through the glass
  var REST = 63, REST_LH = 68, GREET_W = 1700;   // the name line of the greeting (30% of "Welcome."): it shrinks only if wider than this (screen width less the 110 px margins)

  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function r2(v) { return Math.round(v * 100) / 100; }
  function esc(t) { return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function setText(e, t) { if (e.textContent !== t) e.textContent = t; }

  // ---- What is in the dock -------------------------------------------------------------------
  // file name (logos/<file>.svg), name, drawn height in px (set by eye so the marks weigh the same), width / height of the file, webOS app id
  var LOGOS = [
    ["netflix", "Netflix", 34, 3.700, "netflix"], ["espn", "ESPN", 32, 4.044, "com.espn.espnplus-prod"], ["youtube", "YouTube", 36, 1.4285, "youtube.leanback.v4"],
    ["prime", "Prime Video", 40, 3.249, "amazon"], ["peacock", "Peacock", 36, 4.0175, "com.peacock.tv"], ["hulu", "Hulu", 35, 3.036, "hulu"],
    ["hbomax", "HBO Max", 46, 1.386, "com.wbd.stream"], ["disney", "Disney+", 52, 1.828, "com.disney.disneyplus-prod"], ["appletv", "Apple TV", 36, 1.980, "com.apple.appletv"]
  ];
  LOGOS.forEach(function (l, i) { l.at = i; });   // the first order, for apps never opened
  var ALL = LOGOS.slice();   // every app; LOGOS is the ones shown (the remote's Customise sheet can hide some)
  var MONO = {youtube: 1};   // their play triangle is cut out in logos-mono
  var ROWS = ["Appearance", "Day colour", "Day strength", "Night colour", "Night strength", "Day starts", "Night starts", "Glass blur", "Edit note", "LG Home"];
  var BLUR = 7, NOTE = 8, HOME = 9;   // sheet rows that are not colour or time

  // ---- Greeting: a new one every day, same all day ---------------------------------------------
  var NAMES = [
    "my little cutie patootie", "my little peanut", "my one and true God", "my little dandelion",
    "my little butterball", "my little dumpling", "Your Royal Couchness",
    "my little cootsy wootsy poopsy toopsy moopsy", "my little dingleberry", "sweet baby cheeses",
    "my little chicken nugget", "Supreme Leader", "my little potato", "you absolute unit", "my little stinker",
    "my little croissant", "O Captain, my Captain", "my little gremlin", "my little meatball",
    "you gorgeous disaster", "my little noodle", "fat ass", "my little bean", "my little pickle",
    "you beautiful weirdo", "my little cinnamon roll", "my little Pop-Tart", "my little turnip",
    "my little goober", "you sleepy little raccoon", "my little jellybean", "Chief Executive Napper",
    "my little marshmallow", "my little wombat", "you menace", "my little biscuit", "my little squish",
    "you bitch", "my little ravioli", "my little hot pocket", "you radiant potato", "my little goose",
    "my little butterbean", "my little tater tot", "my little gumdrop", "you legend", "my little snickerdoodle",
    "my little cabbage patch doll", "my little pumpkin", "my little waffle", "my little sugarplum",
    "my little baked bean", "my little muffin", "my little crumpet", "my little pudding cup",
    "my little sasquatch", "my little honey bun", "old sport", "my little moon pie", "my little chaos goblin",
    "my little boo boo bear", "my little snugglebutt"
  ];
  var DEFNOTE = "This is the TV.", OLDNOTE = "Make yourself at home.", note = DEFNOTE, shownDay = -1, greet = "";
  function noteOf(v) { return !v || v === OLDNOTE ? DEFNOTE : v; }   // the old default counts as not set
  try { note = noteOf(localStorage.getItem("message")); } catch (e) {}
  function setGreeting() {
    var d = new Date(), day = q.day ? Number(q.day) : Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000), l, i;
    if (day === shownDay) return;
    shownDay = day; greet = NAMES[day % NAMES.length];
    greet = greet.charAt(0).toUpperCase() + greet.slice(1) + ",";   // the name opens the sentence: "My little peanut," then "Welcome."
    l = document.querySelectorAll(".rest");
    for (i = 0; i < l.length; i++) l[i].textContent = greet;
    fitGreeting();
  }
  function fitGreeting() {   // only the name line shrinks, and only as far as it must; "Welcome." never changes
    var l = document.querySelectorAll(".rest"), size = REST, i;
    if (!l.length) return;
    for (;;) {
      for (i = 0; i < l.length; i++) { l[i].style.fontSize = size + "px"; l[i].style.lineHeight = Math.round(size * REST_LH / REST) + "px"; }
      if (l[0].offsetWidth <= GREET_W || size <= 24) break;
      size -= 1;
    }
  }
  function setNote() { var l = document.querySelectorAll(".note"), i; for (i = 0; i < l.length; i++) l[i].textContent = note; }

  // ---- settings: colour of the whole page and the glass blur, saved in localStorage ----
  var DEF = {mode: "auto", day: {h: 30, s: 0.6}, night: {h: 18, s: 0.75}, dayAt: 420, nightAt: 1140, blur: true}, cfg = JSON.parse(JSON.stringify(DEF));
  if (!STEP) try { var sv = JSON.parse(localStorage.getItem("tv.settings")); if (sv && sv.day && sv.night && sv.mode) { cfg = sv; if (typeof cfg.blur !== "boolean") cfg.blur = true; } } catch (e) {}
  function save() { if (!STEP) try { localStorage.setItem("tv.settings", JSON.stringify(cfg)); } catch (e) {} }
  function hsl(h, s, l) {   // "r, g, b" (s, l in 0..1)
    var a = s * Math.min(l, 1 - l), f = function (n) { var k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
    return f(0) + ", " + f(8) + ", " + f(4);
  }
  function minutes() { var d = new Date(); return STEP ? 21 * 60 + 41 : d.getHours() * 60 + d.getMinutes(); }
  function isNight() {
    var m = minutes(), r = sheetOpen ? sel - s0 : -1;   // on a day row of the sheet show the day scheme, on a night row the night one
    if (r === 1 || r === 2 || r === 5) return false; if (r === 3 || r === 4 || r === 6) return true;
    return cfg.mode === "night" || (cfg.mode === "auto" && !(cfg.dayAt <= m && m < cfg.nightAt)); }
  function apply() {
    var night = isNight(), c = night ? cfg.night : cfg.day, r = document.documentElement.style;
    r.setProperty("--shade", hsl(c.h, 0.6 * c.s, 0.07)); r.setProperty("--tint", hsl(c.h, 0.9 * c.s, 0.8));
    r.setProperty("--lens", hsl(c.h, 0.8 * c.s, 0.97)); r.setProperty("--dim", night ? "0.2" : "0.04");
    // the room: a light top left, a neighbouring bloom to the right (day: the hue on the red side, 25 degrees back; on the yellow side it went olive), a base that falls to the shade
    r.setProperty("--c1", hsl(c.h, 0.45 + 0.5 * c.s, night ? 0.52 : 0.64)); r.setProperty("--c2", hsl((c.h + (night ? 25 : 335)) % 360, 0.3 + 0.5 * c.s, night ? 0.4 : 0.56));
    r.setProperty("--c3", hsl(c.h, 0.12 + 0.6 * c.s, night ? 0.19 : 0.36));
    document.documentElement.classList.toggle("noblur", !cfg.blur);   // Glass blur: Off
  }
  function fmt(m) { var h = Math.floor(m / 60) % 24, mm = m % 60; return ((h % 12) || 12) + ":" + (mm < 10 ? "0" : "") + mm + (h < 12 ? " AM" : " PM"); }
  function bar(c, strength) {
    var p = Math.round((strength ? c.s : c.h / 360) * 278), bg = strength ? ' style="background:linear-gradient(90deg,#8d8d94,hsl(' + c.h + ',80%,58%))"' : "";
    return '<span class="bar' + (strength ? "" : " hue") + '"' + bg + '><i class="knob" style="left:' + p + 'px"></i></span>';
  }
  function opt(name, on) { return '<span class="opt' + (on ? " pick" : "") + '">' + name + "</span>"; }
  function sheetInner() {
    var h = '<p class="stitle">Settings</p>', i, ctl, o = ["auto", "day", "night"];
    for (i = 0; i < ROWS.length; i++) {
      ctl = i === 0 ? o.map(function (m) { return opt(m.charAt(0).toUpperCase() + m.slice(1), cfg.mode === m); }).join("")
        : i === 1 ? bar(cfg.day) : i === 2 ? bar(cfg.day, 1) : i === 3 ? bar(cfg.night) : i === 4 ? bar(cfg.night, 1)
        : i === 5 ? '<span class="val">' + fmt(cfg.dayAt) + "</span>" : i === 6 ? '<span class="val">' + fmt(cfg.nightAt) + "</span>"
        : i === BLUR ? opt("On", cfg.blur) + opt("Off", !cfg.blur) : '<span class="chev">›</span>';
      h += '<div class="srow" style="top:' + (STOP + i * PITCH) + 'px"><span>' + ROWS[i] + "</span>" + ctl + "</div>";
    }
    return h + '<p class="shint">Left and right change a setting. Back closes.</p>';
  }
  function change(i, d) {
    var c = i < 3 ? cfg.day : cfg.night;
    if (i === 0) { var o = ["auto", "day", "night"]; cfg.mode = o[(o.indexOf(cfg.mode) + d + 3) % 3]; }
    else if (i === 1 || i === 3) c.h = (c.h + 6 * d + 360) % 360;
    else if (i === 2 || i === 4) c.s = clamp(Math.round((c.s + 0.05 * d) * 100) / 100, 0, 1);
    else if (i === 5) cfg.dayAt = (cfg.dayAt + 30 * d + 1440) % 1440;
    else if (i === 6) cfg.nightAt = (cfg.nightAt + 30 * d + 1440) % 1440;
    else cfg.blur = !cfg.blur;
    apply(); save(); draw();
  }
  function draw() { for (var i = 0; i < sc.length; i++) sc[i].innerHTML = sheetInner(); }

  // ---- the page: built from the inputs, drawn twice (on the glass, and in the lens) ----
  var stage = $("stage"), ground = $("ground"), win = $("win"), lit = $("lit"), tray = $("tray"), sheet = $("sheet");
  var sc = [], under = [], inn, msg, solo = null, later = null;
  var words = [{t: "Settings", open: true}], inputSig = "[]";

  function src(i, layer) { return "logos" + (layer === "ground" && MONO[LOGOS[i][0]] ? "-mono/" : "/") + LOGOS[i][0] + ".svg"; }
  function page(layer) {
    var h = '<div class="hero"><p class="rest">' + esc(greet) + '</p><p class="hello">Welcome.</p><p class="note">' + esc(note) + '</p></div><div class="clock"><b></b><span></span></div>', i, x, lg, w;
    for (i = 0, x = X0; i < LOGOS.length; i++) {
      lg = LOGOS[i]; w = Math.round(lg[2] * LOGO_K * lg[3]);
      h += '<img class="logo" src="' + src(i, layer) + '" alt="' + lg[1] + '" style="left:' + x + 'px;top:' + Math.round(ROW_C - lg[2] * LOGO_K / 2) + 'px;width:' + w + 'px;height:' + Math.round(lg[2] * LOGO_K) + 'px">';
      x += w + GAP;
    }
    h += '<div class="words">';
    for (i = 0; i < words.length; i++) h += '<span class="word' + (words[i].dead ? " dead" : "") + '">' + esc(words[i].t) + "</span>";
    return h + '</div><div class="sheetc"></div>';
  }
  function build() {   // the inputs changed: draw everything again, keep the selection
    later = null;
    ground.innerHTML = page("ground");
    lit.innerHTML = '<div id="in" class="page">' + page("lit") + '<div id="msg"><span></span></div></div>';
    inn = $("in"); msg = $("msg"); solo = null;
    inn.style.zoom = LENS;   // laid out bigger rather than stretched, so it stays sharp
    under = document.querySelectorAll(".logo, .clock"); sc = document.querySelectorAll(".sheetc");
    draw(); setGreeting(); clock(); layout(false);
  }

  // ---- where things are (measured from the drawing on the field; the one in the lens is identical) ----
  var items = [], rows = [], sel = 0, opening = false, sheetOpen = false, pill = 0, s0 = 0;   // s0: item number of the sheet's first row
  function clearRows() { rows = []; for (var i = 0; i < SB + ROWS.length; i++) rows.push([]); }
  clearRows();
  function box(el) { var l = 0, t = 0, e = el; while (e && e !== ground) { l += e.offsetLeft; t += e.offsetTop; e = e.offsetParent; } return {l: l, t: t, r: l + el.offsetWidth, b: t + el.offsetHeight}; }
  function add(row, name, b, l, t, r, bt, say, pic) {
    var it = {row: row, name: name, box: b, l: l, t: t, r: r, b: bt, say: say, el: pic};
    rows[row].push(items.length); items.push(it); return it;
  }
  function measure() {
    var qa = function (c) { return ground.querySelectorAll(c); }, i, b, m, it, list;
    var ll = lit.querySelectorAll(".logo"), lw = lit.querySelectorAll(".word");
    items = []; clearRows();
    for (list = qa(".logo"), i = 0; i < list.length; i++) {   // row 0: the dock
      b = box(list[i]);
      it = add(0, LOGOS[i][1], b, b.l - 34, ROW_C - 48, b.r + 34, ROW_C + 48, "Opening…", ll[i]);
      it.go = launcher(LOGOS[i][4], LOGOS[i][1]);
    }
    for (list = qa(".word"), i = 0; i < list.length; i++) {   // row 1: a word is its pill
      b = box(list[i]);
      it = add(1, words[i].t, b, b.l, b.t, b.r, b.b, words[i].say, lw[i]);
      if (words[i].open) { it.open = true; pill = items.length - 1; }
      else { it.input = true; it.dead = !!words[i].dead; it.go = launcher(words[i].appId, words[i].t); }
    }
    s0 = items.length;
    for (i = 0; i < ROWS.length; i++) {   // the sheet's rows: the lens is the row
      m = STOP + i * PITCH;
      it = add(SB + i, ROWS[i], {l: 1196, t: m, r: 1840, b: m + SROW}, 1196, m, 1840, m + SROW, i === HOME ? "Opening…" : undefined, sc[1]);
      it.sheet = true;
      if (i === HOME) it.go = launcher("com.webos.app.home", "LG Home");
      else if (i === NOTE) it.act = editNote;
      else if (i === BLUR) it.act = function () { change(BLUR, 1); };
    }
  }
  function layout(snap) {   // measure again (fonts arrive, data changes) and keep the selection where it was
    var keep = items[sel], key = keep && !keep.sheet ? keep.row + "|" + keep.name : "", si = sel - s0, i;
    snap = snap || !window.__ready;   // the lens does not fly in at start-up
    fitGreeting(); measure();
    sel = 0;   // the first app
    if (sheetOpen) sel = s0 + clamp(si, 0, ROWS.length - 1);
    else for (i = 0; i < s0; i++) if (items[i].row + "|" + items[i].name === key) sel = i;
    apply();
    if (snap && !opening) jump(items[sel]); else aim(items[sel]);
    render(); wake();
    window.__ready = true;
  }

  // ---- the plate: four edges, each a critically damped spring ----
  function Sp(x) { this.x = x; this.v = 0; this.t = x; this.w = FAST; }
  function sp(s, dt) { var a = -s.w * s.w * (s.x - s.t) - 2 * s.w * s.v; s.v += a * dt; s.x += s.v * dt; }
  var L = new Sp(0), T = new Sp(0), R = new Sp(0), B = new Sp(0);
  var P = new Sp(0), D = new Sp(0), S = new Sp(0), now = 0, pressEnd = -1;   // P: the press, D: the field closing over everything else
  D.w = 14; S.w = 16;   // S: the settings sheet fading in
  function edge(s, v, outward) { if (v !== s.t) s.w = outward ? FAST : SLOW; s.t = v; }
  // the edge that has to reach further out goes first, the edge that lets go follows: the plate stretches, then relaxes
  function aim(rc) { edge(L, rc.l, rc.l < L.t); edge(R, rc.r, rc.r > R.t); edge(T, rc.t, rc.t < T.t); edge(B, rc.b, rc.b > B.t); }
  function jump(rc) { L.x = L.t = rc.l; T.x = T.t = rc.t; R.x = R.t = rc.r; B.x = B.t = rc.b; L.v = T.v = R.v = B.v = 0; }

  // ---- Selecting and opening --------------------------------------------------------------------
  var openTimer = 0;
  function setStatus(t) { setText($("status"), t); }
  function select(n) { sel = n; apply(); aim(items[n]); setStatus(""); wake(); }
  function lean(dx, dy) { (dx > 0 ? R : dx < 0 ? L : dy > 0 ? B : T).v += (dx + dy) * 700; wake(); }
  function move(dx, dy) {
    var it = items[sel], row = rows[it.row], n = -1, i, d, next, best = 1e9;
    if (sheetOpen) {   // the sheet: up and down between rows, left and right change the value
      if (dx) { if (sel - s0 < NOTE) { change(sel - s0, dx); return; } }
      else if (sel + dy >= s0 && sel + dy < s0 + ROWS.length) { select(sel + dy); return; }
      lean(dx, dy); return;
    }
    next = it.row + dy < SB ? rows[it.row + dy] : null;
    if (dx) n = row[row.indexOf(sel) + dx];
    else if (next) for (i = 0; i < next.length; i++) {   // up and down: the thing whose left edge is nearest
      d = Math.abs(items[next[i]].box.l - it.box.l);
      if (d < best) { best = d; n = next[i]; }
    }
    if (n === undefined || n < 0) {   // nowhere to go: the plate leans that way and comes back
      lean(dx, dy); return;
    }
    select(n);
  }
  function ok() {
    var it = items[sel], rc, w;
    P.t = 1; P.w = 60; pressEnd = now + 80; wake();
    if (it.open) { sheetOpen = true; S.t = 1; select(s0); return; }
    if (it.act) { it.act(); return; }
    if (!it.say) return;
    opening = true;
    msg.firstChild.textContent = it.say;
    if (it.sheet) {   // a sheet row: the lens stays, the row says it
      msg.style.cssText = "visibility:visible;top:" + it.t + "px;height:" + SROW + "px;padding:0 22px;left:" + it.l + "px;width:" + (it.r - it.l) + "px";
      rc = it; solo = it.el; solo.className += " on"; inn.className = "page solo";
    } else {          // a logo or a word: the lens grows sideways to say it, to the left when the dock ends on the right
      msg.style.cssText = "visibility:visible;top:" + it.t + "px;height:" + (it.b - it.t) + "px;padding:0 30px";
      w = msg.offsetWidth + 8;
      if (it.box.r + w > DOCK_R) { rc = {l: it.box.l - w, t: it.t, r: it.r, b: it.b}; msg.style.left = rc.l + "px"; msg.style.justifyContent = "flex-end"; }
      else { rc = {l: it.l, t: it.t, r: it.box.r + w, b: it.b}; msg.style.left = it.box.r + "px"; }
      msg.style.width = w + "px";
      solo = it.el; solo.className += " on"; inn.className = "page solo";
    }
    D.t = 1; aim(rc);
    clearTimeout(openTimer); openTimer = setTimeout(closeOpen, 15000);   // the app never came: give the page back
    if (it.go) it.go();
  }
  function closeOpen() {   // Back, a failed launch, the timeout, or the page coming back
    var it = items[sel];
    if (!opening) return;
    opening = false; clearTimeout(openTimer);
    D.t = 0; aim(it); wake();
  }
  function closeSheet() { sheetOpen = false; S.t = 0; select(pill); }
  function back() { if (opening) closeOpen(); else if (sheetOpen) closeSheet(); }
  function home() {   // the page comes up: the lens goes back to the first app
    closeOpen();
    if (!editor.open) { if (sheetOpen) closeSheet(); select(0); }
    wake();
  }

  // ---- The inputs -----------------------------------------------------------------------------------
  function redraw() { if (opening) later = build; else build(); }   // not while the lens is saying "Opening…"
  // inputs: [{label, appId, connected}]. Plugged-in ones are lit, the rest are dim.
  function setInputs(list) {
    var sig = JSON.stringify(list), i;
    if (sig === inputSig) return;
    inputSig = sig; words = [];
    for (i = 0; i < list.length; i++) words.push({t: list[i].label, say: "Switching…", appId: list[i].appId, dead: list[i].connected === false});
    words.push({t: "Settings", open: true});
    redraw();
  }
  var DEMO_STATE = {inputs: [{label: "HDMI 1", appId: "com.webos.app.hdmi1", connected: true}, {label: "HDMI 2", appId: "com.webos.app.hdmi2", connected: false}]};
  function loadState() {
    if (DEMO) { setInputs(DEMO_STATE.inputs); return; }
    luna("luna://com.webos.service.eim/getAllInputStatus", {}, function (r) {
      if (!r.returnValue || !Array.isArray(r.devices)) return;
      setInputs(r.devices.filter(function (d) { return /^HDMI/.test(d.id); }).map(function (d) {
        // "connected" is true even for an empty port on this TV; hdmiPlugIn means something is plugged in
        return {label: d.label, appId: d.appId, connected: d.hdmiPlugIn !== undefined ? d.hdmiPlugIn : d.connected};
      }));
    });
  }

  // ---- The note -----------------------------------------------------------------------------------
  var editor = $("editor"), text = $("text");
  function editNote() { text.value = note; editor.showModal(); text.focus(); }
  function closeEditor() { editor.close(); wake(); }
  editor.addEventListener("cancel", function (e) { e.preventDefault(); closeEditor(); });
  $("save").onclick = function () {
    try { localStorage.setItem("message", text.value); } catch (e) {}
    note = noteOf(text.value); setNote();
    closeEditor();
  };
  $("cancel").onclick = closeEditor;

  // ---- Keys and the pointer -------------------------------------------------------------------------
  function pick(r, i) { if (!sheetOpen && rows[r][i] !== undefined) { select(rows[r][i]); ok(); } }   // a number key opens the thing
  // ---- the idle view: after IDLE_MS without a key the page rests (in place of LG's screen saver, for as long as the TV lets it).
  // Any key brings the page back and does nothing else. ?idle=1 shows it at once (for a still).
  var IDLE_MS = 90000, IDLE_SPEED = 52, lastKey = Date.now(), idleEl = $("idle"), orb = $("orb"), idleOn = false, idleShown = "", idleT = 0;
  var glows = idleEl.querySelectorAll(".glow"), glowN = 0, glowAt = 0, ox = 0, oy = 0, vx = 1, vy = 1;   // IDLE_SPEED: pixels a second
  function idleDigits(el, t) {   // each character in its own box, so each can float by itself (style.css, "the idle view")
    var i, h = "";
    for (i = 0; i < t.length; i++) h += t.charAt(i) === ":" ? '<span class="colon">:</span>' : '<span class="d' + (t.length - i - (i < t.indexOf(":") ? 1 : 0)) + '">' + t.charAt(i) + "</span>";   // d1 = last digit, so 9:41 and 10:41 move alike
    el.innerHTML = h;
  }
  function idleDraw() {
    var d = new Date(), h = d.getHours(), m = d.getMinutes(), t = ((h % 12) || 12) + ":" + (m < 10 ? "0" : "") + m, el = $("idle-time");
    setText($("idle-day"), ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d.getDay()] + ", " +
      ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][d.getMonth()] + " " + d.getDate());
    if (t === idleShown) return;
    if (!idleShown) { idleDigits(el, t); idleShown = t; return; }
    idleShown = t; el.className = "out";   // a new minute: the old digits slip up and away, the new ones settle in
    setTimeout(function () { idleDigits(el, t); void el.offsetWidth; el.className = ""; }, 800);
  }
  // every TEXT_S seconds the time gives way to the stones for DIAL_S seconds, then back (style.css "the idle view")
  var TEXT_S = Number(q.text) || 30, DIAL_S = Number(q.dial) || 30, dialT = 0, sunA = 0;
  function dialHands() {   // the hour's stone is lit (the next one half, as the hour wears on); the shaft of light points at the minute
    var d = new Date(), m = d.getMinutes() + d.getSeconds() / 60, h = d.getHours() % 12, i, c;
    for (i = 0; i < 12; i++) { c = "st" + (i === h ? " lit" : i === (h + 1) % 12 && m >= 30 ? " near" : ""); if ($("st" + i).getAttribute("class") !== c) $("st" + i).setAttribute("class", c); }
    var a = m * 6; a += 360 * Math.round((sunA - a) / 360); sunA = a;   // 59 -> 0 goes forward, not the whole way back
    $("sun").style.transform = "rotate(" + a + "deg)";
  }
  var idleWay = "t-drift";
  function dialCycle(on) {
    clearTimeout(dialT);
    if (on) { $("sun").style.transition = "none"; dialHands(); void $("sun").offsetWidth; $("sun").style.transition = ""; }   // in place before it shows, no sweep from the last time
    if (!on) { var ways = ["t-drift", "t-fade", "t-zoom", "t-turn"], w; do { w = ways[Math.floor(Math.random() * 4)]; } while (w === idleWay); idleWay = w; }   // never the same change twice in a row
    idleEl.className = idleOn ? "on " + idleWay + (on ? " dial" : "") : "";
    if (idleOn) dialT = setTimeout(function () { dialCycle(!on); }, (on ? DIAL_S : TEXT_S) * 1000);
  }
  function idlePlace() { orb.style.transform = "translate3d(" + Math.round(ox) + "px, " + Math.round(oy) + "px, 0)"; }
  function idleLeg() {   // one straight glide to the nearest wall ahead; there it turns and the room takes its next colours
    var W = window.innerWidth - orb.offsetWidth, H = window.innerHeight - orb.offsetHeight, tx = vx > 0 ? W - ox : ox, ty = vy > 0 ? H - oy : oy, d = Math.max(1, Math.min(tx, ty)), secs = d / IDLE_SPEED;
    ox += vx * d; oy += vy * d;
    if (tx <= ty) vx = -vx;
    if (ty <= tx) vy = -vy;
    orb.style.transition = "transform " + secs + "s linear"; idlePlace();
    idleT = setTimeout(function () {
      if (Date.now() - glowAt > 9000) {   // not on a quick second wall in a corner: a colour set gets time to come up before it goes
        glowAt = Date.now(); glows[glowN].className = glows[glowN].className.replace(" lit", ""); glowN = (glowN + 1) % glows.length; glows[glowN].className += " lit";
      }
      idleLeg();
    }, secs * 1000);
  }
  function idleShow(on) {
    var i;
    if (on === idleOn) return;
    idleOn = on; clearTimeout(idleT);
    if (on) {
      idleShown = ""; idleDraw();
      glowAt = Date.now();
      for (i = 0; i < glows.length; i++) glows[i].className = glows[i].className.replace(" lit", "") + (i === glowN ? " lit" : "");
      ox = Math.round((window.innerWidth - orb.offsetWidth) * (0.15 + 0.5 * Math.random())); oy = Math.round((window.innerHeight - orb.offsetHeight) * (0.15 + 0.5 * Math.random()));   // a new start each time
      orb.style.transition = "none"; idlePlace();
      idleT = setTimeout(idleLeg, 60);
    }
    idleEl.className = on ? "on " + idleWay : "";
    clearTimeout(dialT); if (on) dialT = setTimeout(function () { dialCycle(true); }, TEXT_S * 1000);
  }
  // LG's own screen saver: the TV asks its listeners before it starts it. While our page is in front we say no and show ours
  // instead; behind another app we say yes. ponytail: if the TV refuses this to a dev app (unknown, 28 Nov), LG's saver still wins.
  function holdScreenSaver() {
    if (!window.PalmServiceBridge) return;
    var b = new PalmServiceBridge();
    b.onservicecallback = function (r) {
      var m, ok;
      try { m = JSON.parse(r); } catch (e) { return; }
      window.__screenSaver = m;   // for looking at it from the debugger
      if (m.timestamp === undefined) return;
      ok = document.hidden;
      if (!ok && !padWs) { lastKey = 0; idleShow(true); }   // the notepad open: just say no, never cover it
      new PalmServiceBridge().call("luna://com.webos.service.tvpower/power/responseScreenSaverRequest", JSON.stringify({clientName: "__ID__.tv", ack: ok, timestamp: m.timestamp}));
    };
    b.call("luna://com.webos.service.tvpower/power/registerScreenSaverRequest", JSON.stringify({subscribe: true, clientName: "__ID__.tv"}));
    window.__ssBridge = b;   // kept, or the subscription ends with it
  }
  if (!DEMO) holdScreenSaver();
  function idleTick() {
    if (idleOn) { idleDraw(); if (/ dial/.test(idleEl.className)) dialHands(); }
    else if (Date.now() - lastKey > IDLE_MS && !document.hidden && !padWs && !editor.open) idleShow(true);
  }
  function onKey(e) {
    lastKey = Date.now();
    if (idleOn) { idleShow(false); if (e.preventDefault) e.preventDefault(); return; }
    var k = e.keyCode, n;
    if (editor.open) {
      if (k === 461) { e.preventDefault(); closeEditor(); }   // Back
      else if (e.target === text) { if (k === 40) { e.preventDefault(); $("save").focus(); } }
      else if (k === 38) { e.preventDefault(); text.focus(); }
      else if (k === 37 || k === 39) { e.preventDefault(); (e.target === $("save") ? $("cancel") : $("save")).focus(); }
      return;
    }
    if (k === 461 || k === 27 || k === 8) { e.preventDefault(); back(); return; }   // Back (Esc and Backspace for a desktop)
    if (opening) { e.preventDefault(); if (DEMO) closeOpen(); return; }
    if (k === 37) move(-1, 0); else if (k === 39) move(1, 0); else if (k === 38) move(0, -1); else if (k === 40) move(0, 1);
    else if (k === 13) ok();
    else if (k >= 49 && k <= 57) pick(0, k - 49);                      // 1-9: the nine apps, in dock order
    else if (k === 48) { for (n = 0; n < rows[1].length; n++) if (items[rows[1][n]].input && !items[rows[1][n]].dead) { pick(1, n); break; } }   // 0: the first input with something plugged in
    else return;
    e.preventDefault();
  }
  document.addEventListener("keydown", onKey);
  function hit(e) {   // the thing under the pointer, or -1 (the stage may be scaled on a desktop)
    var b = stage.getBoundingClientRect(), k = b.width / 1920, x = (e.clientX - b.left) / k, y = (e.clientY - b.top) / k, i, it;
    for (i = 0; i < items.length; i++) { it = items[i]; if (!!it.sheet === sheetOpen && x >= it.l && x < it.r && y >= it.t && y < it.b) return i; }
    return -1;
  }
  stage.addEventListener("mousemove", function (e) { var n = hit(e); if (!opening && n >= 0 && n !== sel) select(n); else wake(); });   // pointing selects
  stage.addEventListener("click", function (e) { var n = hit(e); if (!opening && n >= 0 && !editor.open) { if (n !== sel) select(n); ok(); } });   // a click opens

  // ---- drawing: only while something is moving ----
  var running = false, last = 0, lastWake = 0;
  function step(ms) {
    var n = Math.max(1, Math.ceil(ms / 4)), dt = ms / 1000 / n, i;
    for (i = 0; i < n; i++) {
      now += ms / n;
      if (pressEnd >= 0 && now >= pressEnd) { P.t = 0; P.w = 20; pressEnd = -1; }
      sp(L, dt); sp(T, dt); sp(R, dt); sp(B, dt); sp(P, dt); sp(D, dt); sp(S, dt);
    }
    render();
    if (later && !opening && D.x < 0.02) later();
  }
  function render() {
    var l = L.x.toFixed(2), t = T.x.toFixed(2), k = 1 - LENS;
    win.style.width = (R.x - L.x).toFixed(2) + "px";
    win.style.height = (B.x - T.x).toFixed(2) + "px";
    win.style.transform = "translate3d(" + l + "px," + t + "px,0) scale(" + (1 - 0.04 * P.x).toFixed(4) + ")";
    // the second drawing stays in register with the first, grown by LENS about the middle of the lens
    lit.style.transform = "translate3d(" + ((L.x + R.x) / 2 * k - L.x).toFixed(2) + "px," + ((T.x + B.x) / 2 * k - T.x).toFixed(2) + "px,0)";
    ground.style.opacity = (1 - clamp(D.x, 0, 1)).toFixed(3);
    var so = clamp(S.x, 0, 1), d = 1 - clamp(D.x, 0, 1);
    sc[0].style.opacity = sc[1].style.opacity = so.toFixed(3);
    for (var q2 = 0; q2 < under.length; q2++) under[q2].style.opacity = (1 - so).toFixed(3);   // the dock and the clock make way for the sheet
    tray.style.opacity = (d * (1 - so)).toFixed(3);
    sheet.style.opacity = (so * d).toFixed(3); sheet.style.visibility = so < 0.005 ? "hidden" : "visible";
    msg.firstChild.style.opacity = clamp((D.x - 0.3) / 0.7, 0, 1).toFixed(3);
    if (!opening && D.x < 0.02) { msg.style.visibility = "hidden"; if (solo) { inn.className = "page"; solo.className = solo.className.replace(" on", ""); solo = null; } }
  }
  function still() {
    var s = [L, T, R, B, P, D, S], i;
    for (i = 0; i < s.length; i++) if (Math.abs(s[i].x - s[i].t) > 0.01 || Math.abs(s[i].v) > 0.05) return false;
    return pressEnd < 0;
  }
  // The loop stops when everything has settled. Left alone for 45 seconds it also stops whatever it is doing;
  // any key, the pointer or new data starts it again.
  function frame(ts) {
    step(Math.min(50, ts - last)); last = ts;
    if (still() || (Date.now() - lastWake > 45000 && !opening)) { running = false; return; }
    requestAnimationFrame(frame);
  }
  function wake() { lastWake = Date.now(); if (STEP || running) return; running = true; last = performance.now(); requestAnimationFrame(frame); }

  function clock() {
    var d = new Date(), h = d.getHours(), m = d.getMinutes(), i, b = document.querySelectorAll(".clock b"), s = document.querySelectorAll(".clock span");
    var time = STEP ? "9:41 PM" : ((h % 12) || 12) + ":" + (m < 10 ? "0" : "") + m + (h < 12 ? " AM" : " PM");
    var day = STEP ? "Monday" : ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d.getDay()];
    for (i = 0; i < b.length; i++) { b[i].textContent = time; s[i].textContent = day; }
    setGreeting(); apply();
  }
  function fit() {   // a desktop window that is not 1920x1080 shows the whole stage, scaled
    var k = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    if (Math.abs(k - 1) < 0.002) { stage.style.transform = stage.style.left = stage.style.top = ""; return; }
    stage.style.left = Math.round((window.innerWidth - 1920 * k) / 2) + "px";
    stage.style.top = Math.round((window.innerHeight - 1080 * k) / 2) + "px";
    stage.style.transform = "scale(" + k + ")";
  }

  // ---- Launching ------------------------------------------------------------------------------------
  var pending = [];   // keeps bridges alive until they answer
  function luna(uri, payload, done) {   // ask the TV's own service bus
    if (!window.PalmServiceBridge) { if (done) done({returnValue: false, errorText: "only works on the TV"}); return; }
    var bridge = new PalmServiceBridge();
    pending.push(bridge);
    bridge.onservicecallback = function (response) {
      pending.splice(pending.indexOf(bridge), 1);
      var result;
      try { result = JSON.parse(response); } catch (e) { result = {returnValue: false, errorText: "unexpected response"}; }
      if (done) done(result);
    };
    bridge.call(uri, JSON.stringify(payload));
  }
  function launch(id, params, done) {
    luna("luna://com.webos.applicationManager/launch", params ? {id: id, params: params} : {id: id}, done);
  }
  // Last used first (his pick, 28 Nov): an app opened from the dock moves to the front; the order is kept on the TV.
  function dock() { var h = cfg.hide || []; LOGOS = ALL.filter(function (l) { return h.indexOf(l[0]) < 0; }); byRecent(); }
  function byRecent() {
    var r = [];
    try { r = JSON.parse(localStorage.getItem("tv.recent")) || []; } catch (e) {}
    LOGOS.sort(function (a, b) { var i = r.indexOf(a[4]), j = r.indexOf(b[4]); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j) || (a.at - b.at); });
  }
  function used(id) {
    var r = [];
    try { r = JSON.parse(localStorage.getItem("tv.recent")) || []; } catch (e) {}
    r = [id].concat(r.filter(function (x) { return x !== id; }));
    if (!STEP && !DEMO) try { localStorage.setItem("tv.recent", JSON.stringify(r)); } catch (e) {}
    reorder = true;   // drawn again when the page comes back, not under his eyes
  }
  var reorder = false;
  function launcher(id, label, params) {
    return function () {
      homeWindowEnd = 0;
      if (!params) used(id);
      launch(id, params, function (r) {
        if (r.returnValue || DEMO) return;
        closeOpen();
        setStatus(label + ": " + (r.errorText || "could not open"));
      });
    };
  }

  // ---- Home button ------------------------------------------------------------------------------------
  // The helper (homekey/) launches us with fromHomekey right after Home. LG's launcher can still
  // finish loading a moment later and cover us; activate() is ignored while hidden, so for a few
  // seconds after a Home launch, if we're hidden and nothing was pressed here, launch ourselves
  // again (at most twice).
  var homeWindowEnd = 0, reraises = 0;
  function params() {
    try { return JSON.parse((sys && sys.launchParams) || "{}"); } catch (e) { return {}; }
  }
  function armReraise(first, second) {
    homeWindowEnd = Date.now() + 8000;
    reraises = 0;
    setTimeout(maybeReraise, first);
    setTimeout(maybeReraise, second);
  }
  function maybeReraise() {
    if (!document.hidden || Date.now() > homeWindowEnd || reraises >= 2) return;
    reraises++;
    launch("__ID__.tv", {fromHomekey: true, reraise: true});
  }
  // Settings sent by the phone app (its Customise sheet) as launch params {set: {...}}: only known fields, only sane values.
  function take(n) {
    if (!n || typeof n !== "object") return;
    if (n.mode === "auto" || n.mode === "day" || n.mode === "night") cfg.mode = n.mode;
    ["day", "night"].forEach(function (k) { var c = n[k]; if (c && c.h >= 0 && c.h < 360 && c.s >= 0 && c.s <= 1) cfg[k] = {h: Number(c.h), s: Number(c.s)}; });
    ["dayAt", "nightAt"].forEach(function (k) { if (n[k] >= 0 && n[k] < 1440) cfg[k] = Math.round(n[k]); });
    if (typeof n.blur === "boolean") cfg.blur = n.blur;
    if (n.hide && n.hide.join) { var hide = n.hide.filter(function (x) { return typeof x === "string"; }).slice(0, ALL.length - 1); if (JSON.stringify(hide) !== JSON.stringify(cfg.hide || [])) { cfg.hide = hide; if (inn) { dock(); build(); home(); } } }   // a slider moves often: rebuild only for the dock   // never all of them
    save(); apply();
    if (typeof n.note === "string") { try { localStorage.setItem("message", n.note); } catch (e) {} note = noteOf(n.note); setNote(); }
  }
  // ---- the notepad: mirrors the sketch pad of the phone remote. The phone opens a WebSocket and says where (launch params
  // {pad: {host, port}}); every stroke comes as {t: "line", p: [[x, y], ...]} with x, y as parts of the paper. {pad: false} closes it.
  var padEl = $("pad"), padCv = $("padc"), padG = padCv.getContext ? padCv.getContext("2d") : null, padWs = null, padR = 0.8, padAt = 0;
  // The note lives on the home page, in the open space right of the greeting (his ask, 28 Nov): it shows only when there is
  // something on it, stays through Done, restarts and switching off, and goes only when he presses Clear on the phone.
  var noteLines = [], noteSeen = {}, noteSaveT = 0, noteText = "";
  function noteSave() { clearTimeout(noteSaveT); noteSaveT = setTimeout(function () { if (!STEP) try { localStorage.setItem("tv.note", JSON.stringify({r: padR, l: noteLines, t: noteText})); } catch (e) {} }, 800); }
  function noteLine(p) {
    var i, w = padCv.width, h = padCv.height;
    padG.beginPath(); padG.moveTo(p[0][0] * w, p[0][1] * h);
    if (p.length === 1) padG.lineTo(p[0][0] * w + 0.1, p[0][1] * h);
    for (i = 1; i < p.length; i++) padG.lineTo(p[i][0] * w, p[i][1] * h);
    padG.stroke();
  }
  function padSize() {   // sized to the open space, in the shape of the phone's paper; sizing wipes the canvas, so everything is drawn again
    var h = noteText ? 420 : 480, w = Math.round(h * padR), i;   // words on top: a shorter drawing, so the pane clears the dock
    if (w > 900) { w = 900; h = Math.round(w / padR); }
    padCv.width = w; padCv.height = h;
    padG.lineWidth = Math.max(3, w / 90); padG.lineCap = padG.lineJoin = "round"; padG.strokeStyle = "#fff";
    for (i = 0; i < noteLines.length; i++) noteLine(noteLines[i]);
    padCv.style.display = noteLines.length ? "" : "none";   // only words: the pane is as small as they are
    setText($("padt"), noteText);
    padEl.hidden = !noteLines.length && !noteText;
  }
  function padClose() { if (padWs) { padWs.onmessage = padWs.onclose = padWs.onerror = null; padWs.close(); padWs = null; } }   // only the line to the phone; the note stays
  function padOpen(o) {
    padClose();
    if (!padG || !o || !/^\d{1,3}(\.\d{1,3}){3}$/.test(o.host) || !(o.port > 1023 && o.port < 65536)) return;   // only a plain home-network address
    idleShow(false); lastKey = Date.now(); padAt = Date.now();
    padWs = new WebSocket("ws://" + o.host + ":" + o.port);
    var ws = padWs; ws.onclose = ws.onerror = function () { if (padWs === ws) padWs = null; };   // the phone locked or left: the note stays, the page may rest again
    padWs.onmessage = function (e) {
      var m;
      try { m = JSON.parse(e.data); } catch (x) { return; }
      lastKey = Date.now();   // drawing counts as being there: no idle view over it
      if (m.t === "size" && m.r > 0.2 && m.r < 5) { if (!noteLines.length && m.r !== padR) { padR = m.r; padSize(); } }
      else if (m.t === "clear") { noteLines = []; noteSeen = {}; noteText = ""; padSize(); noteSave(); }
      else if (m.t === "text") { noteText = String(m.s || "").slice(0, 140); padSize(); noteSave(); }
      else if (m.t === "line" && m.p && m.p.length && !noteSeen[e.data] && noteLines.length < 6000) {   // the phone sends the drawing again when the link is new: not twice
        noteSeen[e.data] = 1; noteLines.push(m.p); if (noteLines.length === 1) padSize(); else noteLine(m.p); noteSave();
      }
    };
  }
  (function () {   // the note from last time
    var n = null, i;
    try { n = JSON.parse(localStorage.getItem("tv.note")); } catch (e) {}
    if (n && typeof n.t === "string") noteText = n.t;
    if (n && n.l && n.l.length && padG) { padR = n.r > 0.2 && n.r < 5 ? n.r : 0.8; noteLines = n.l; for (i = 0; i < n.l.length; i++) noteSeen[JSON.stringify({t: "line", p: n.l[i]})] = 1; }
    if (padG) padSize();
  })();
  function onLaunch() {
    var p = params();
    if (p.set) take(p.set);
    if (p.pad !== undefined) { if (p.pad) padOpen(p.pad); else padClose(); }
    if (p.idle) { lastKey = 0; idleShow(true); }   // "show the idle view now" (asked for from outside, e.g. to look at it)
    if (p.fromHomekey && !p.reraise) armReraise(1500, 4000);
  }
  function arrive() { home(); }   // the page comes up again
  document.addEventListener("webOSRelaunch", function () {
    onLaunch();
    if (!params().idle) { lastKey = Date.now(); idleShow(false); }   // Home (or any launch) wakes the page
    if (params().pad || params().idle) return;   // the notepad or the idle view just opened: stay as we are
    if (Date.now() - padAt > 8000) padClose();   // not the helper's own launches that follow right after the page is brought up (they closed the pad at once, 28 Nov)
    if (!document.hidden && !editor.open) home();   // Home while already home
  });
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) return maybeReraise();
    if (reorder) { reorder = false; dock(); build(); }
    arrive();
    loadState();
  });
  ["keydown", "mousedown"].forEach(function (type) {
    document.addEventListener(type, function () { homeWindowEnd = 0; }, true);
  });
  ["mousemove", "mousedown"].forEach(function (type) {   // the Magic Remote's pointer counts as being there, and wakes the idle view
    document.addEventListener(type, function () { lastKey = Date.now(); if (idleOn) idleShow(false); }, true);
  });

  // ---- Start ------------------------------------------------------------------------------------------
  fit();
  window.addEventListener("resize", fit);
  dock();
  build();
  loadState();
  if (!STEP) setInterval(clock, 10000);
  if (!STEP) setInterval(idleTick, 10000);
  if (q.idle) idleShow(true);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { layout(true); });   // text widths change when the fonts arrive
  setInterval(function () { if (!document.hidden) loadState(); }, 15000);   // catches a console being plugged in
  onLaunch();
  // Start the helper. Launching it hides this page, so it reopens us with fromHomekey; skip the launch in
  // that case or we'd loop. If the helper cannot start (Developer Mode ran out), nothing reopens us and the
  // screen would stay black, so come back by ourselves.
  if (params().set) take(params().set);   // opened by the phone app with new settings
  // A fresh start (the TV had dropped the page behind another app) launches the helper below, and that launch closes this page:
  // the helper opens it again at once, but without what it was asked to show. So the ask is kept for that second start.
  (function () {
    var p = params(), keep = null;
    try { keep = JSON.parse(localStorage.getItem("tv.pending")); localStorage.removeItem("tv.pending"); } catch (e) {}
    if (p.pad || p.idle) { try { localStorage.setItem("tv.pending", JSON.stringify({at: Date.now(), pad: p.pad, idle: p.idle})); } catch (e) {} }
    else if (keep && Date.now() - keep.at < 20000) p = keep;
    if (p.pad) padOpen(p.pad);
    if (p.idle) { lastKey = 0; idleShow(true); }
  })();
  if (!DEMO && !params().fromHomekey) { launch("__ID__.tv.homekey"); armReraise(2500, 5000); }

  window.__advance = step;
  window.__who = function () { return items[sel].name + (opening ? " (opening)" : ""); };

  // ?bench=1: play a fixed set of moves and report how long the frames took (for measuring the real TV).
  if (q.bench) (function () {
    var keys = [39, 39, 39, 39, 39, 40, 39, 39, 13, 40, 40, 39, 39, 39, 39, 461, 38, 13, 461], i = 0, ts = [], last = 0;   // along the dock, the pills, Settings and a colour change, back, an app and back
    function count(now) { if (last) ts.push(now - last); last = now; if (i <= keys.length) requestAnimationFrame(count); }
    function next() {
      var sum = 0, n, out;
      if (i < keys.length) { onKey({keyCode: keys[i++], preventDefault: function () {}}); setTimeout(next, 700); return; }
      i++;
      ts.sort(function (a, b) { return a - b; });
      for (n = 0; n < ts.length; n++) sum += ts[n];
      out = {frames: ts.length, avg: r2(sum / ts.length), p50: r2(ts[ts.length >> 1]), p95: r2(ts[Math.floor(ts.length * 0.95)]), max: r2(ts[ts.length - 1]), blur: cfg.blur, w: window.innerWidth, h: window.innerHeight};
      setStatus(JSON.stringify(out));
      new Image().src = "bench?" + encodeURIComponent(JSON.stringify(out) + " " + navigator.userAgent);
    }
    requestAnimationFrame(count);
    setTimeout(next, 3000);
  })();
})();
