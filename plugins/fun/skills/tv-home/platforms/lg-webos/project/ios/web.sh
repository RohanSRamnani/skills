#!/bin/sh
# Build step (run by Xcode): puts the remote page and what it needs into the app, from where they already live in this repo.
# So there is one copy of the page: remote/index.html serves the Mac's relay and this app alike.
set -e
src="$SRCROOT/.."; res="$TARGET_BUILD_DIR/$UNLOCALIZED_RESOURCES_FOLDER_PATH"
rm -rf "$res/web"; mkdir -p "$res/web/fonts"
cp "$src/remote/index.html" "$src/remote/icon.png" "$res/web/"
cp -R "$src/app/logos" "$src/app/logos-mono" "$res/web/"
cp "$src/app/fonts/instrument-serif-400.woff2" "$src/app/fonts/geist-100-900.woff2" "$res/web/fonts/"
# ponytail: the Mac's pairing key rides along, so the TV does not ask "allow?" again. Fine on his own phone;
# pair afresh (leave the key out, say yes on the TV once) before the app ever goes to anyone else.
if [ -f "$src/tools/.ssap-key" ]; then cp "$src/tools/.ssap-key" "$res/ssap-key"; fi
