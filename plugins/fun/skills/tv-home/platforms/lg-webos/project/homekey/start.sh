#!/bin/sh
# Native-app entry: start homekey.js detached (once) so it outlives this launch.
D=$(cd "$(dirname "$0")" && pwd)
# Already running: ask it to reopen the dashboard (launching us closed it).
if [ -f /tmp/__ID__.tv.homekey.pid ] && kill -USR1 "$(cat /tmp/__ID__.tv.homekey.pid)" 2>/dev/null; then exit 0; fi
[ -f "$D/run.log" ] && [ "$(wc -c < "$D/run.log")" -gt 500000 ] && : > "$D/run.log"
export NODE_PATH=/usr/lib/nodejs:/usr/lib/node_modules
setsid node "$D/homekey.js" </dev/null >>"$D/run.log" 2>&1 &
echo $! > /tmp/__ID__.tv.homekey.pid
exit 0
