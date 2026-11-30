---
name: tv-home
description: Give a smart TV its own home screen (greeting, app dock, clock, a note you can draw from your phone, a calm idle screen), keep the maker's launcher from coming back where the TV allows it, and add a phone remote (voice, typing, sketch pad). Works out what the person's TV can do first: LG webOS, Google TV / Android TV, Samsung Tizen, Fire TV, Roku or anything else. Use when someone wants a custom TV home screen, a TV phone remote, or to get rid of their TV's launcher, ads or screen saver.
---

# TV home screen

Puts a custom home page on the person's TV and keeps it there, plus a phone remote. Pictures: `gallery/tv-home/` at the root of the skills repo.

The pieces, whatever the TV:

1. **Home page**: a web page (plain ES5, runs on old TV browsers) with the greeting, clock, app dock, note and idle screen. Starting point: `platforms/lg-webos/project/app/`. Only a handful of calls in `app.js` talk to the TV (`luna(...)`, `webOSSystem`, `PalmServiceBridge`): swap those for the platform's own.
2. **Install**: get that page onto the TV as an app (sideload / developer mode).
3. **Home takeover**: the Home key, and switching the TV on, land on our page instead of the maker's launcher.
4. **Phone remote**: a page or iPhone app that talks to the TV over Wi-Fi (`platforms/lg-webos/project/remote/` and `ios/` are the starting points; only the "send a key / launch an app" layer changes per TV).

## Rules while doing this

- Never type the person's passwords, account details or developer-mode passphrases. They type them. Keep any pairing key out of git and out of chat.
- Ask before pressing keys, launching apps or turning the TV off while someone may be watching.
- Disable or replace nothing on the TV until the replacement is proven to come back on Home; always leave the way back (for example `adb shell pm enable <launcher>`).
- Install software on their computer only with their OK.

## Steps

1. **Identify the TV.** Ask the brand and model (or read it off the TV's settings / the network: `nc -z` on 3000/3001 = LG, 8001/8002 = Samsung, 8060 = Roku, 5555 = Android/Fire with network ADB on). Find its IP and MAC (`arp -n <ip>`).
2. **Pick the playbook.**
   - LG webOS: follow `platforms/lg-webos/README.md`. Fully built and tested end to end.
   - Google TV / Android TV, Samsung Tizen, Fire TV, Roku: read `platforms/other-tvs.md` for what is known to work.
   - Anything else, or if the notes look stale: look it up before building. Search the maker's developer docs and recent forum posts for: how to install your own app (developer mode, sideloading), whether an app can become the home screen or catch the Home key, whether it can start on power-on, and what local network control exists (keys, app launch, wake-on-LAN). Check the dates; firmware updates close these doors often.
3. **Tell them what their TV allows** in one or two lines before building: full takeover, takeover with a catch, or "home page as an app plus phone remote only". Then build the most the TV allows.
4. **Build and install** the four pieces for that platform, reusing the LG code wherever the logic is the same. Keep new platform code in `platforms/<platform>/` next to the LG one.
5. **Prove it** on the real TV: press Home, turn the TV off and on, send a key from the phone. Say plainly what you could not test.
6. If it worked on a new platform, write what you learned into `platforms/other-tvs.md` (or a new `platforms/<platform>/README.md`) so the next person starts from it.
