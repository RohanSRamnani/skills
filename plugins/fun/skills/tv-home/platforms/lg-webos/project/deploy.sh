#!/bin/sh
# Package, install and (re)launch __NAME__ TV + its Home-key helper. Run from anywhere.
# Needs Developer Mode on at the TV (port 9922 open); the helper then keeps it on by itself (homekey/homekey.js).
set -e
B="${ARES_BIN:-$(dirname "$(command -v ares-package || echo "$HOME/.local/bin/ares-package")")}"   # where the webOS CLI (ares-*) lives
cd "$(dirname "$0")"
"$B/ares-package" -o . -e "*.backup" -e "*webOSTVjs*" app   # webOSTVjs: LG's helper library, unused by the page
# youtube.js and shows.json belong to the dropped "keep watching" row: they stay off the TV.
# The leading * matters: this ares-package silently ignores an exclude that is a plain file name.
"$B/ares-package" -o . -e "*youtube.js" -e "*shows.json" homekey
# Uninstalling is what stops the detached helper process; "not installed" is fine.
"$B/ares-install" -d lgtv --remove __ID__.tv.homekey 2>/dev/null || true
"$B/ares-install" -d lgtv __ID__.tv.homekey_1.0.0_all.ipk
"$B/ares-install" -d lgtv __ID__.tv_1.0.0_all.ipk
# Closing an app that isn't running returns an error; that's expected, so ignore it.
"$B/ares-launch" -d lgtv --close __ID__.tv 2>/dev/null || true
"$B/ares-launch" -d lgtv __ID__.tv
