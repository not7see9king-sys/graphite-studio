#!/bin/sh
# Gate B: prove the image reaches a session and starts the product in it.
#
# This runs after display-manager.service, which is far too early to judge anything:
# sddm goes active the moment it launches its own greeter X server, seconds before
# autologin is attempted and long before a compositor has a socket. The first version of
# this script checked for a session socket once, immediately, and therefore always
# reported session=none - a measurement bug that looked exactly like a broken image.
#
# So it waits, in stages, for what it actually cares about:
#   1. a display manager process   (the greeter exists)
#   2. a session socket            (a compositor came up, i.e. autologin worked)
#   3. the product process         (the app is running inside that session)
#
# Every field is a fact observed inside the guest; the gate outside only reads it.
set -u

now() { date +%s; }
until_at() { echo $(( $(now) + ${1:-120} )); }

dm=""
dm_deadline=$(until_at 120)
while [ "$(now)" -lt "$dm_deadline" ]; do
    for candidate in sddm gdm lightdm greetd; do
        if pgrep -x "$candidate" >/dev/null 2>&1; then
            dm=$candidate
            break
        fi
    done
    [ -n "$dm" ] && break
    sleep 2
done

session_socket() {
    [ -S /tmp/.X11-unix/X0 ] && { echo x11; return; }
    for sock in /run/user/*/wayland-*; do
        [ -S "$sock" ] && { echo wayland; return; }
    done
    echo none
}

session=none
sess_deadline=$(until_at 180)
while [ "$(now)" -lt "$sess_deadline" ]; do
    session=$(session_socket)
    [ "$session" != none ] && break
    sleep 3
done

# The session autostarts the app, so it appears after the compositor does.
app=no
if [ "$session" != none ]; then
    app_deadline=$(until_at 120)
    while [ "$(now)" -lt "$app_deadline" ]; do
        if pgrep -x graphite-studio >/dev/null 2>&1; then
            app=yes
            break
        fi
        sleep 3
    done
fi

# Missing shared libraries are the classic "binary installed, app cannot start" defect:
# a Tauri app whose webkit or GTK deps are absent dies instantly and no build gate
# notices, because the file is present.
missing=$(ldd /usr/bin/graphite-studio 2>/dev/null | grep -c 'not found' || true)

# /dev/dri appears once the GPU driver binds, before any session does.
render=software
ls /dev/dri/renderD* >/dev/null 2>&1 && render=gpu

printf 'GRAPHITE-GUICHECK: OK dm=%s session=%s app=%s render=%s missing_libs=%s\n' \
    "${dm:-none}" "$session" "$app" "$render" "${missing:-0}" > /dev/console

# Anything still wrong is explained only in the journal, and the gate cannot reach into
# the guest. Emit it: a PAM refusal and a compositor crash are different defects with
# different fixes, and no amount of reasoning outside the VM distinguishes them.
if [ "$session" = none ] || [ "$app" = no ]; then
    {
        printf 'GRAPHITE-GUICHECK-DIAG: sddm=%s\n' "$(systemctl is-active sddm 2>/dev/null || echo unknown)"
        journalctl -b --no-pager -u sddm -u 'plasma*' -u 'kwin*' -n 40 2>/dev/null |
            sed 's/^/GRAPHITE-DIAG: /'
        printf 'GRAPHITE-GUICHECK-DIAG: sessions=%s\n' \
            "$(ls /usr/share/wayland-sessions /usr/share/xsessions 2>/dev/null | tr '\n' ' ')"
        printf 'GRAPHITE-GUICHECK-DIAG: failed_units=%s\n' \
            "$(systemctl list-units --state=failed --no-legend --no-pager 2>/dev/null | awk '{print $1}' | tr '\n' ' ')"
        printf 'GRAPHITE-GUICHECK-DIAG: graphite_procs=%s\n' \
            "$(pgrep -a graphite-studio 2>/dev/null | head -3 | tr '\n' '|')"
    } > /dev/console 2>&1
fi

exit 0
