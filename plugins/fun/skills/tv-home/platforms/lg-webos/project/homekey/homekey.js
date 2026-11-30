'use strict';
// Relaunches __ID__.tv when Home is pressed, and keeps Developer Mode from running out.
// IR and Magic Remote: relay.pl grabs the device so webOS never sees Home (no LG launcher at all)
// and passes every other key through to a sibling device.
// Other remotes, the phone app, or if the relay dies: read-only watch; LG's launcher then opens
// first and we launch over it after HOME_DELAY_MS (the dashboard re-raises itself if covered).
//   node homekey.js --check    self-check of the "hours left" reading; runs on any computer
var fs = require('fs');
var https = require('https');
var spawn = require('child_process').spawn;

// Hours left in the Developer Mode session, from LG's answer ({"errorMsg":"999:58:40"}), or null if it says anything else.
function hours(body) {
  var m = /"errorMsg"\s*:\s*"(\d+):(\d\d):(\d\d)"/.exec(body);
  return m ? Number(m[1]) + Number(m[2]) / 60 : null;
}
if (process.argv[2] === '--check') {
  var assert = require('assert');
  assert.strictEqual(hours('{"result":"success","errorCode":"200","errorMsg":"999:30:40"}'), 999.5);
  assert.strictEqual(hours('{"result":"success","errorCode":"200","errorMsg":"0:00:00"}'), 0);
  assert.strictEqual(hours('{"result":"success","errorCode":"200","errorMsg":"GNL"}'), null);   // the answer to a reset, not a time
  assert.strictEqual(hours('<html>'), null);
  console.log('check passed');
  process.exit(0);
}

var Service = require('webos-service');
var service = new Service('__ID__.tv.homekey');
var HOME_CODES = [773, 125, 102, 172]; // 773 = IR remote Home, 125 = network remote Home
var POWER_CODES = [116];           // KEY_POWER (seen on event1)
var POWER_OFF_SETTLE_MS = 5000;    // after Power, let the TV finish switching off before the first try
var WAKE_POLL_MS = 2000;
var HOME_DELAY_MS = 700;           // tune: lower = less LG flash, too low and LG's launcher lands on top more often
var EVENT_SIZE = process.arch === 'arm' ? 16 : 24; // struct input_event (32-bit userland here)
var watchers = {}, tries = {}, lastHome = 0;

function log(s) { console.log(new Date().toISOString() + ' ' + s); }

// Grabbed device name -> sibling device that receives its non-Home events.
var RELAY = { 'LGE RCU': 'Smart Remote RCU Input', 'LGE M-RCU - Builtin [0]': 'LGE M-RCU - Builtin [1]' };

// { name: 'eventN' } for every input device, from /proc (sysfs isn't visible in every jail).
function inputDevices() {
  var map = {};
  fs.readFileSync('/proc/bus/input/devices', 'utf8').split('\n\n').forEach(function (b) {
    var name = (b.match(/N: Name="(.*)"/) || [])[1], ev = (b.match(/event\d+/) || [])[0];
    if (name && ev) map[name] = ev;
  });
  return map;
}

function onHome(dev, grabbed) {
  var now = Date.now();
  if (now - lastHome < 1000) return;
  lastHome = now;
  log('home ' + dev + (grabbed ? ' (grabbed)' : ''));
  setTimeout(openDashboard, grabbed ? 0 : HOME_DELAY_MS);
}

// Power: the TV is going off or coming on, and the wake press itself never reaches us. So after
// Power (or after this process was frozen for a while) keep asking webOS to open the dashboard:
// while the TV is off it answers "cannot launch in suspend mode", and the first yes is the wake.
// ponytail: a TV switched off some other way (sleep timer, phone) is only noticed if we get frozen.
var wakeTimer = null;
function waitForWake(why, delay) {
  if (wakeTimer) return;
  log('waiting for wake: ' + why);
  wakeTimer = setTimeout(function poll() {
    var answered = false;
    // While the TV sleeps a launch can get no answer at all, and then nothing would ever ask again (seen 28 Nov: "waiting for
    // wake" and then silence; the TV woke on HDMI 1). So a launch without an answer in 4 s counts as "not yet", and we ask again.
    var guard = setTimeout(function () { if (!answered) wakeTimer = setTimeout(poll, WAKE_POLL_MS); }, 4000);
    openDashboard(function (ok) {
      if (answered) return;
      answered = true; clearTimeout(guard);
      if (ok) {
        wakeTimer = null;
        log('awake');
        // The TV reopens its last input a few seconds into waking and covers us, so open again after it.
        [5000, 12000, 20000].forEach(function (ms) { setTimeout(openDashboard, ms); });
        return;
      }
      wakeTimer = setTimeout(poll, WAKE_POLL_MS);
    }, true);
  }, delay);
}
function onKey(dev, code) {
  if (POWER_CODES.indexOf(code) !== -1) {
    // The TV wakes on whatever was in front when it went off (HDMI 1 flashed first, 28 Nov). So put our page in front as it goes off.
    openDashboard(null, true);
    waitForWake('power key', POWER_OFF_SETTLE_MS);
  }
}
var lastTick = Date.now();
setInterval(function () { // a long gap between ticks means we were frozen while the TV slept
  var now = Date.now();
  if (now - lastTick > 15000) { clearTimeout(wakeTimer); wakeTimer = null; waitForWake('resumed after ' + Math.round((now - lastTick) / 1000) + 's', 0); }   // woke from a freeze: start asking afresh, even if a wait was stuck
  lastTick = now;
}, 2000);

// ---- Developer Mode stays on -------------------------------------------------------------------
// LG wipes this helper and the home page when the Developer Mode session (1000 hours) runs out; the TV checks the
// session with LG's server when it restarts. So twice a day the hours are filled back up, with nothing on screen:
//   1. LG's own Developer Mode app is started in the background with {extend: true} (= its Extend button).
//      That only takes while the app is not already loaded (seen on this TV, 28 Nov 2026), so
//   2. if the hours did not go up, LG's server is asked directly, which is the request the app itself makes.
// LG is asked for the hours left before and after: run.log says what happened, and a miss is tried again.
var TOKEN_FILE = '/var/luna/preferences/devmode_enabled';   // the session's token; LG's Developer Mode app writes it
var LG_URL = 'https://developer.lge.com/secure/';
var RENEW_EVERY_MS = 12 * 36e5, APP_SETTLE_MS = 20000;
var FULL_HOURS = 999.9;   // LG answers 999:59 right after a refill
var nextRenew = 0, lgSaid = null;

function askLG(page, done) {   // done(body); '' when this TV has no token or LG gave no answer within 8 seconds
  var token = '';
  function fin(body) { if (done) { var d = done; done = null; d(body); } }
  try { token = fs.readFileSync(TOKEN_FILE, 'utf8').trim(); } catch (e) {}
  if (!token) return fin('');
  var req = https.get(LG_URL + page + '.dev?sessionToken=' + encodeURIComponent(token), function (res) {
    var body = '';
    res.on('data', function (d) { body += d; });
    res.on('end', function () { fin(body); });
  });
  req.on('error', function () { fin(''); });
  req.setTimeout(8000, function () { fin(''); req.abort(); });
}
function hoursLeft(done) {   // done(hours) or done(null); a new kind of bad answer is logged once, not every minute
  askLG('CheckDevModeSession', function (body) {
    var h = hours(body);
    // Only LG's own short JSON goes into the log: an error page could repeat the address, and the token is in it.
    if (h === null && body !== lgSaid) log('developer mode: LG says ' + (body.charAt(0) === '{' ? body.slice(0, 120) : 'nothing usable (no token here, or no network)'));
    lgSaid = h === null ? body : null;
    done(h);
  });
}
function renew() {
  nextRenew = Date.now() + 60000;   // no answer from LG (just after waking the network is not up yet): again in a minute
  hoursLeft(function (before) {
    if (before === null) return;
    if (before >= FULL_HOURS) { nextRenew = Date.now() + RENEW_EVERY_MS; return; }
    nextRenew = Date.now() + 36e5;   // LG answers but the hours stay down: again in an hour
    service.call('luna://com.webos.applicationManager/launch', { id: 'com.palmdts.devmode', params: { extend: true }, preload: 'full' }, function (m) {
      setTimeout(function () {
        hoursLeft(function (mid) {
          if (mid >= FULL_HOURS) return renewed(before, mid, 'LG\'s app');
          askLG('ResetDevModeSession', function () {
            hoursLeft(function (after) {
              if (after >= FULL_HOURS) return renewed(before, after, 'LG\'s server (its app, launched in the background, answered ' + JSON.stringify(m.payload) + ' and did nothing)');
              log('developer mode: NOT renewed, ' + (after === null ? before : after).toFixed(1) + ' h left, the launch of LG\'s app said ' + JSON.stringify(m.payload));
            });
          });
        });
      }, APP_SETTLE_MS);
    });
  });
}
function renewed(before, after, by) {
  nextRenew = Date.now() + RENEW_EVERY_MS;
  log('developer mode: ' + before.toFixed(1) + ' -> ' + after.toFixed(1) + ' h left, renewed by ' + by);
}
setInterval(function () { if (Date.now() >= nextRenew) renew(); }, 30000);

// fromHomekey tells the dashboard not to launch us (launching us hides it).
function openDashboard(done, quiet) {
  var t = Date.now();
  service.call('luna://com.webos.applicationManager/launch', { id: '__ID__.tv', params: { fromHomekey: true } }, function (m) {
    var ok = m.payload.returnValue === true;
    if (ok || !quiet) log('launch ' + (Date.now() - t) + 'ms ' + JSON.stringify(m.payload));
    if (typeof done === 'function') done(ok);
  });
}

function watch(dev) {
  if (watchers[dev] || tries[dev] >= 3) return;   // a device that cannot be read is given up after three tries, not retried for ever
  tries[dev] = (tries[dev] || 0) + 1;
  var buf = Buffer.alloc(0);
  var child = watchers[dev] = spawn('cat', ['/dev/input/' + dev]); // cat avoids blocking libuv's threadpool
  child.stdout.on('data', function (chunk) {
    tries[dev] = 0;
    buf = Buffer.concat([buf, chunk]);
    for (; buf.length >= EVENT_SIZE; buf = buf.slice(EVENT_SIZE)) {
      var type = buf.readUInt16LE(EVENT_SIZE - 8), code = buf.readUInt16LE(EVENT_SIZE - 6), value = buf.readInt32LE(EVENT_SIZE - 4);
      if (type !== 1 || value !== 1) continue;
      if (HOME_CODES.indexOf(code) !== -1) onHome(dev, false);
      else if (POWER_CODES.indexOf(code) !== -1) onKey(dev, code);
    }
  });
  child.stderr.on('data', function (d) { log(dev + ' ' + String(d).trim()); });
  child.on('exit', function (c) { log(dev + ' watcher exited ' + c); delete watchers[dev]; });
}

function startRelay(devices) {
  var pairs = Object.keys(RELAY).filter(function (n) { return devices[n] && devices[RELAY[n]]; })
    .map(function (n) { return devices[n] + ':' + devices[RELAY[n]]; });
  if (!pairs.length) return [];
  var relay = spawn('perl', [__dirname + '/relay.pl'].concat(pairs)), out = '';
  relay.stdout.on('data', function (d) {
    out += d;
    var lines = out.split('\n'); out = lines.pop();
    lines.forEach(function (l) {
      var m = l.match(/^KEY (\S+) (\d+)$/);
      if (/^HOME /.test(l)) onHome(l.slice(5), true);
      else if (m) onKey(m[1], Number(m[2]));
      else log('relay: ' + l);
    });
  });
  relay.stderr.on('data', function (d) { log('relay error: ' + String(d).trim()); });
  relay.on('exit', function (c) { // grabs are released; fall back to watching those devices
    log('relay exited ' + c + ', watching instead');
    pairs.forEach(function (p) { watch(p.split(':')[0]); });
  });
  return pairs.map(function (p) { return p.split(':')[0]; });
}

service.activityManager.create('homekey', function () {}); // keep webos-service's idle timer from exiting us
var devices = inputDevices(), grabbed = startRelay(devices), started = false;
// The TV makes the devices for phones and network remotes ("LGE Network Input", "Smart Remote RCU Input") only when one first
// connects, often long after we started. So look again every few seconds; a Home from a device we never watched goes to LG's page.
// ponytail: late devices are only watched (LG's launcher flashes first), never grabbed; restart the relay with the new pair if that flash matters.
function watchAll() {
  var d;
  try { d = inputDevices(); } catch (e) { return; }
  Object.keys(d).filter(function (n) { return /RCU|TONE|Simple Premium|Network Input/.test(n) && grabbed.indexOf(d[n]) === -1 && !watchers[d[n]] && !(tries[d[n]] >= 3); })
    .forEach(function (n) { watch(d[n]); if (started) log('now also watching ' + d[n] + ' (' + n + ')'); });
}
watchAll(); started = true;
setInterval(watchAll, 5000);
log('started pid=' + process.pid + ' relaying ' + grabbed + ' watching ' + Object.keys(watchers));
process.on('SIGUSR1', function () { openDashboard(); }); // start.sh pokes us when the dashboard launched us again
openDashboard(); // the dashboard that started us was closed by that launch; bring it back
