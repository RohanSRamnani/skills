# Other TVs: what is known (checked Nov 2026, not yet tried by this skill)

Re-check before relying on any of this; makers close these routes in updates.

## Google TV / Android TV (Sony, TCL, Hisense Android, Philips, Chromecast, Shield)

- **Install:** wrap the home page in a small Android app (a full-screen WebView), declared as a HOME/LEANBACK launcher activity. Install with `adb connect <ip>:5555; adb install` (turn on Developer options > USB/network debugging first).
- **Home takeover:** possible. `adb shell cmd package set-home-activity <pkg>/<activity>`, or disable the stock launcher (`com.google.android.apps.tv.launcherx` on Google TV, `com.google.android.tvlauncher` on Android TV) so Home asks for a new default. Recent Google TV updates broke some takeovers, and on at least one Hisense set Home did nothing once the stock launcher was off: prove Home works before disabling anything; an accessibility service that catches the Home key is the fallback.
- **Phone remote:** `adb shell input keyevent` / `am start` over the network, or the Android TV Remote protocol.

## Fire TV

- **Install:** sideload an APK as above (Settings > My Fire TV > Developer options).
- **Home takeover:** Amazon blocks custom default launchers; the working approach is a helper that notices the Home press and opens our app right after (the same idea as the LG helper). Amazon has blocked such apps before.
- **Phone remote:** network ADB, as above.

## Samsung Tizen

- **Install:** Apps panel, type `12345`, turn Developer mode on with the computer's IP, restart the TV, then install a Tizen web app (`.wgt`) with Tizen Studio / `sdb`. The home page is already a web app, so this is mostly packaging. Turning developer mode off removes sideloaded apps.
- **Home takeover:** no official way. The open-source AeroTizen project makes an app act as home (opens on power-on, comes back on Home) on some models; its compatibility list says which.
- **Phone remote:** the TV's WebSocket remote API on port 8001/8002 (accept the prompt on the TV once); wake with Wake-on-LAN.

## Roku

- **Install:** Home ×3, Up ×2, Right, Left, Right, Left, Right turns on developer mode; then upload a channel zip at `http://<ip>`. The page must be rewritten in BrightScript/SceneGraph (no web view). One sideloaded channel at a time.
- **Home takeover:** not allowed (Roku sandboxes channels). Closest: the phone remote opens our channel instead of Roku's home (`POST http://<ip>:8060/launch/dev`).
- **Phone remote:** easy. Roku's External Control Protocol, plain HTTP on port 8060 (`/keypress/Home`, `/launch/<id>`); needs "Control by mobile apps" on.

## Others (Vizio, Hisense VIDAA, Apple TV, …)

Not looked into yet. Follow step 2 of `SKILL.md`: find the install route, the Home route and the network control, then say what is possible.
