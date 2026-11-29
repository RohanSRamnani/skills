#!/bin/sh
# Checks the iPhone app's link to the TV (ios/Remote/TV.swift) on the Mac, without Xcode or a phone.
#   ios/check.sh            the request rules and the wake-up packet, no network
#   ios/check.sh tv         also asks the real TV its power state and volume (reads only)
#   ios/check.sh tv KEY...  also presses those keys, e.g. VOLUMEUP VOLUMEDOWN
#   ios/check.sh tv type WORDS   also sends those words to the TV (type:youtube = as a search in YouTube)
#   TV_HOST=127.0.0.1 ios/check.sh tv ...   the same on the stand-in TV (node tools/faketv.mjs), not the real one
set -e
cd "$(dirname "$0")"
out="$(mktemp -d)"; trap 'rm -rf "$out"' EXIT
cp ../tools/.ssap-key "$out/ssap-key" 2>/dev/null || true   # the pairing key next to the binary, where the app finds it in its bundle
xcrun swiftc -swift-version 5 Remote/TV.swift check/main.swift -o "$out/check"
"$out/check" "$@"
