---
name: lg-tv-home
description: Replace an LG webOS TV's home screen with a custom one (greeting, app dock, clock, a note you can draw from your phone, a calm idle screen), keep LG's launcher from coming back, and add a phone remote (web page or iPhone app with voice, typing and a widget). Use when someone wants a custom LG TV home screen, an LG TV phone remote, or to get rid of LG's launcher or screen saver. No rooting needed.
---

# LG TV home screen

Puts a custom home page on an LG TV and keeps it there. Pictures: `gallery/lg-tv-home/` at the root of the skills repo.

What gets built (all in `project/`, filled in by `setup.sh`):

| Part | Where | Runs on |
|---|---|---|
| Home page (ES5, Chromium 87 on webOS 22) | `app/` | the TV, as app `$ID.tv` |
| Helper: Home key → our page, wakes on our page, keeps Developer Mode from expiring | `homekey/` (Node 12) | the TV, as `$ID.tv.homekey` |
| Phone remote page + Mac relay | `remote/index.html`, `remote/serve.mjs` | any phone browser, via a computer on the same Wi-Fi |
| iPhone app (voice, typing, sketch pad, widgets), no computer needed | `ios/` | iPhone, built with Xcode |
| TV link tool, stand-in TV, checks | `tools/` | the computer |

Tested on webOS 22 (2022 models). Other webOS versions probably work; say so if untested.

## Rules while doing this

- Never type the person's passwords, their LG account details, or the Developer Mode passphrase. They type them. Pipe any `ares-*` output through `grep -v -i passphrase`. Never print `/var/luna/preferences/devmode_enabled`.
- Never commit or share `tools/.ssap-key` (the TV pairing key).
- Ask before pressing keys, launching apps or turning the TV off while someone may be watching.
- The TV must be on for every install; installs sent to a TV that is off are lost.

## Steps

1. **Ask** only what you can't find: their name (for the app title), a reverse-domain ID like `com.jane`, and whether they want the iPhone app (needs a Mac with Xcode and an Apple ID).
2. **Tools:** Node 22+ (`node -v`), the webOS CLI (`npm install -g @webos-tools/cli`), Google Chrome for the checks (`CHROME=/path` if not in /Applications). Install only with their OK.
3. **Find the TV.** IP: TV Settings > Network > Wi-Fi > Advanced, or scan for port 3001 (`nc -z -G1 <ip> 3001`). MAC: `ping -c1 <ip>; arp -n <ip>` (the Wi-Fi MAC, used to switch it on).
4. **Make the copy:**
   `TV_IP=... TV_MAC=... ID=com.jane NAME=Jane [APPLE_TEAM=...] sh <skill>/setup.sh ~/lg-tv`
   Then `cd ~/lg-tv && node tools/check.mjs && node remote/serve.mjs --check && node homekey/homekey.js --check` — all must pass.
5. **TV settings (the person does these on the TV):**
   - **TV On With Mobile** / "Turn on via Wi-Fi" (under General > Devices; the name varies by year): on. Lets the phone switch it on.
   - Install **Developer Mode** from LG Content Store, sign in with an LG developer account (free, at webostv.developer.lge.com), turn **Dev Mode Status** and **Key Server** on.
6. **Link the computer to the TV:**
   `ares-setup-device -a lgtv -i "host=<TV_IP>" -i "port=9922" -i "username=prisoner"`
   `ares-novacom --device lgtv --getkey` — the person types the passphrase shown on the TV.
7. **Install:** `./deploy.sh`. The new home page should appear. Press Home on the LG remote: our page, not LG's.
8. **Pair for the remote:** `node tools/ssap.mjs ssap://system/getSystemInfo` — the person accepts the prompt on the TV once. The key lands in `tools/.ssap-key`.
9. **Phone remote**, pick one:
   - Page: `node remote/serve.mjs`, open `http://<computer-ip>:8378` on the phone. The computer must stay awake.
   - iPhone app: open `ios/Remote.xcodeproj`, pick their phone, Run. Needs `APPLE_TEAM` in step 4. Talks to the TV directly; the pairing key from step 8 rides along.
10. Show them a picture of the TV if you can (`ssap://tv/executeOneShot`), and say what you did not test.

## Gotchas

- Developer Mode apps are removed when the Dev Mode session runs out (LG gives 1000 h). The helper refills it through LG's own app; if it ever lapses, turn Dev Mode on again and run `./deploy.sh`.
- A fresh launch of the page closes itself once (it starts the helper, which reopens it). That is expected.
- The TV wakes on whatever was in front when it went off; the helper and the phone put our page in front first. Turning off with a sleep timer can still wake on an input.
- LG's screen saver is held off only while our page is in front; over other apps LG's own shows.
- Test changes without a TV: `node tools/faketv.mjs` and `TV_IP=127.0.0.1` (tools) or `TV_HOST=127.0.0.1` (iPhone app).
- Preview the page on a computer: open `app/index.html?demo=1` in Chrome.
- App logos are the services' trademarks, included only to label the buttons.
