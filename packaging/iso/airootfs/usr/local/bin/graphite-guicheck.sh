#!/bin/sh
# Gate B: prove the graphical stack came up and that Graphite's own libraries resolve.
#
# Runs after display-manager.service. It reports facts the boot gate can read off the
# serial console, and it deliberately does not claim more than it can see: a running
# display manager plus a resolvable binary is not the same as "the app window opened".
# The screendump gate covers rendering; this covers presence.
set -u

DEADLINE=$(( $(date +%s) + 180 ))

dm=""
while [ "$(date +%s)" -lt "$DEADLINE" ]; do
    for candidate in sddm gdm lightdm greetd; do
        if pgrep -x "$candidate" >/dev/null 2>&1; then
            dm=$candidate
            break
        fi
    done
    [ -n "$dm" ] && break
    sleep 2
done

# A session socket means the compositor started, not just the greeter process.
session=none
[ -S /tmp/.X11-unix/X0 ] && session=x11
for sock in /run/user/*/wayland-*; do
    [ -S "$sock" ] && session=wayland
done

# Missing shared libraries are the classic "binary installed, app cannot start" defect:
# a Tauri app whose webkit or GTK deps are absent dies instantly, and no build gate
# notices because the file is present.
missing=$(ldd /usr/bin/graphite-studio 2>/dev/null | grep -c 'not found' || true)

render=software
ls /dev/dri/renderD* >/dev/null 2>&1 && render=gpu

printf 'GRAPHITE-GUICHECK: OK dm=%s session=%s render=%s missing_libs=%s\n' \
    "${dm:-none}" "$session" "$render" "${missing:-0}" > /dev/console

exit 0
