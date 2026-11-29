#!/bin/sh
# Makes a working copy of the TV project for one person's TV, with their values filled in.
#   TV_IP=192.168.1.20 TV_MAC=aa:bb:cc:dd:ee:ff ID=com.jane NAME=Jane [APPLE_TEAM=ABCDE12345] sh setup.sh ~/lg-tv
# ID is a reverse-domain prefix of your own (lower case): the TV app becomes $ID.tv, the iPhone app $ID.tvremote.
# APPLE_TEAM is only needed for the iPhone app (Xcode > Settings > Accounts shows it).
# Self-check: sh setup.sh --check
set -e
here="$(cd "$(dirname "$0")" && pwd)"

if [ "$1" = "--check" ]; then
  out="$(mktemp -d)/tv"; trap 'rm -rf "$(dirname "$out")"' EXIT
  TV_IP=10.0.0.9 TV_MAC=AA:bb:cc:dd:ee:0f ID=com.test NAME=Test APPLE_TEAM=TEAM123456 sh "$0" "$out" >/dev/null
  ! grep -rqI '__[A-Z_]*__' "$out" || { echo "FAIL: placeholders left"; exit 1; }
  grep -q '"com.test.tv"' "$out/app/appinfo.json" && grep -q '10.0.0.9' "$out/tools/ssap.mjs" &&
    grep -q '"aabbccddee0f"' "$out/remote/serve.mjs" && grep -q '\[0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0x0f\]' "$out/ios/Remote/TV.swift" &&
    grep -q 'TEAM123456' "$out/ios/Remote.xcodeproj/project.pbxproj" && echo "setup check: ok"
  exit
fi

dest="$1"
[ -n "$dest" ] && [ -n "$TV_IP" ] && [ -n "$TV_MAC" ] && [ -n "$ID" ] && [ -n "$NAME" ] || { sed -n 2,5p "$0"; exit 1; }
[ ! -e "$dest" ] || { echo "$dest already exists: pick a new folder"; exit 1; }
echo "$ID" | grep -Eq '^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*)+$' || { echo "ID must look like com.yourname"; exit 1; }
hex="$(echo "$TV_MAC" | tr -d ':-' | tr 'A-F' 'a-f')"
echo "$hex" | grep -Eq '^[0-9a-f]{12}$' || { echo "TV_MAC must look like aa:bb:cc:dd:ee:ff"; exit 1; }
swift="[$(echo "$hex" | sed -E 's/(..)/0x\1, /g; s/, $//')]"
vendor="$(echo "$ID" | sed 's/.*\.//')"

cp -R "$here/project" "$dest"
grep -rlI '__[A-Z_]*__' "$dest" | while read -r f; do
  sed -i.bak -e "s|__TV_IP__|$TV_IP|g" -e "s|__TV_MAC_HEX__|$hex|g" -e "s|__TV_MAC_SWIFT__|$swift|g" \
    -e "s|__APPLE_TEAM__|${APPLE_TEAM:-__APPLE_TEAM__}|g" -e "s|__ID__|$ID|g" -e "s|__VENDOR__|$vendor|g" -e "s|__NAME__|$NAME|g" "$f"
  rm -f "$f.bak"
done
chmod +x "$dest/deploy.sh" "$dest/ios/check.sh" "$dest/ios/web.sh" "$dest/homekey/start.sh"
echo "Made $dest"
[ -n "$APPLE_TEAM" ] || echo "No APPLE_TEAM: the iPhone app is left out until you run this again with one."
