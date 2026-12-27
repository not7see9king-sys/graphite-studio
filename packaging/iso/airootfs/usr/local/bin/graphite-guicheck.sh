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

# What is on the seat, asked of logind rather than sniffed from sockets.
#
# Two false readings taught this:
#   - sddm's greeter keeps /tmp/.X11-unix/X0 alive for the whole session, so a socket test
#     reports x11 even when the desktop is a Wayland compositor like cage;
#   - 'loginctl list-sessions --no-legend' prints "ID UID USER SEAT TTY", so seat is field
#     4, not 3. Filtering on $3=="seat0" matched nothing and every field came back unknown.
#
# The session that matters is the active one whose class is "user" and whose type is
# wayland or x11: sddm's own greeter session is class "greeter", and the login manager's is
# class "manager", so neither can be mistaken for the desktop.
graphical_session() {
    best=""
    for sid in $(loginctl list-sessions --no-legend 2>/dev/null | awk '{print $1}'); do
        cls=$(loginctl show-session "$sid" -p Class --value 2>/dev/null)
        typ=$(loginctl show-session "$sid" -p Type --value 2>/dev/null)
        act=$(loginctl show-session "$sid" -p Active --value 2>/dev/null)
        [ "$cls" = user ] || continue
        case "$typ" in wayland|x11) ;; *) continue ;; esac
        if [ "$act" = yes ]; then
            echo "$sid"
            return
        fi
        [ -z "$best" ] && best=$sid
    done
    echo "$best"
}

session_socket() {
    sid=$(graphical_session)
    if [ -n "$sid" ]; then
        loginctl show-session "$sid" -p Type --value 2>/dev/null
        return
    fi
    # logind unavailable (early boot, no D-Bus): sockets, Wayland first.
    for sock in /run/user/*/wayland-*; do
        [ -S "$sock" ] && { echo wayland; return; }
    done
    [ -S /tmp/.X11-unix/X0 ] && { echo x11; return; }
    echo none
}

# Which desktop is actually running: "Graphite" when our session holds the seat, "KDE" if
# the image fell back to Plasma. This is the field proving the shell is ours rather than
# merely that *a* desktop came up.
session_desktop() {
    sid=$(graphical_session)
    [ -n "$sid" ] || { echo unknown; return; }
    d=$(loginctl show-session "$sid" -p Desktop --value 2>/dev/null)
    [ -n "$d" ] || { echo unknown; return; }
    echo "${d%%:*}"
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

printf 'GRAPHITE-GUICHECK: OK dm=%s session=%s desktop=%s app=%s render=%s missing_libs=%s\n' \
    "${dm:-none}" "$session" "$(session_desktop)" "$app" "$render" "${missing:-0}" > /dev/console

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
