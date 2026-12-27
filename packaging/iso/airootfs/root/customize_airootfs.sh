#!/usr/bin/env bash
# Runs inside the image during the build. Must fail the build when the product is
# missing: an ISO that boots into a desktop with no Graphite in it is the failure this
# gate exists to catch, and it is cheaper to catch here than after a 2 GB download.
set -euo pipefail

# Desktop session
systemctl enable sddm.service
systemctl enable NetworkManager.service
systemctl enable graphite-livecheck.service

# Live user environment
install -d -m 0755 /etc/skel/Desktop
install -d -m 1777 /tmp

# --- first boot must not stop and ask questions --------------------------------
# A bare Arch image boots into systemd-firstboot, which prompts on the console for
# timezone/keymap/root password. On a live ISO with no keyboard and no operator that
# is a hang: multi-user.target is never reached, so a oneshot unit in its wants list
# never runs. Answer everything statically and mask the service outright.
echo 'GRAPHITE' > /etc/hostname
echo 'LANG=en_US.UTF-8' > /etc/locale.conf
ln -sf /usr/share/zoneinfo/UTC /etc/localtime
systemctl mask systemd-firstboot.service >/dev/null 2>&1 || true

# mkarchiso copies airootfs files with the modes from profiledef's file_permissions, so
# an executable shipped in airootfs can arrive 0644 and then fail at ExecStart with
# "Permission denied" - set and assert it here.
chmod 0755 /usr/local/bin/graphite-capcheck.sh
[ -x /usr/local/bin/graphite-capcheck.sh ] ||
  { echo "GRAPHITE BUILD GATE: capcheck script is not executable" >&2; exit 1; }
chmod 0755 /usr/local/bin/graphite-guicheck.sh
[ -x /usr/local/bin/graphite-guicheck.sh ] ||
  { echo "GRAPHITE BUILD GATE: guicheck script is not executable" >&2; exit 1; }
chmod 0755 /usr/local/bin/graphite-shell
[ -x /usr/local/bin/graphite-shell ] ||
  { echo "GRAPHITE BUILD GATE: shell session script is not executable" >&2; exit 1; }
[ -f /usr/share/wayland-sessions/graphite.desktop ] ||
  { echo "GRAPHITE BUILD GATE: graphite.desktop session file missing" >&2; exit 1; }
systemctl enable graphite-guicheck.service

# --- live session account ------------------------------------------------------
# sddm autologins as this user (etc/sddm.conf.d/10-graphite-autologin.conf) and Plasma
# starts the app from the autostart entry below, so the image lands on the product
# rather than on a greeter. No password: it is a live session, nothing persists.
if ! id graphite >/dev/null 2>&1; then
    useradd -m -G wheel,video,render,audio,input -s /bin/bash graphite
    # A real password rather than passwd -d: sddm's autologin goes through the
    # sddm-autologin PAM stack, and an account with an empty password is rejected by
    # parts of that stack, which fails autologin silently and drops back to a greeter.
    # Public on purpose - it is a live session, nothing persists.
    echo 'graphite:graphite' | chpasswd
fi
# Some sddm packaging gates autologin on group membership; harmless when absent.
getent group autologin >/dev/null 2>&1 && usermod -aG autologin graphite
install -d -m 0755 -o graphite -g graphite /home/graphite/.config/autostart
cat > /home/graphite/.config/autostart/graphite-studio.desktop <<'AUTOSTART'
[Desktop Entry]
Type=Application
Name=Graphite Studio
Comment=Live session autostart for the Graphite Desktop image
Exec=/usr/bin/graphite-studio
X-GNOME-Autostart-enabled=true
X-KDE-autostart-after=panel
AUTOSTART
chown graphite:graphite /home/graphite/.config/autostart/graphite-studio.desktop
id graphite >/dev/null 2>&1 ||
  { echo "GRAPHITE BUILD GATE: live account was not created" >&2; exit 1; }

# KDE's Welcome Center is not an autostart entry - it is the kded_plasma_welcome module,
# which shows the welcome tour whenever plasma-welcomerc has an empty LastSeenVersion
# (see /usr/share/config.kcfg/plasma-welcome.kcfg). Deleting desktop files does nothing.
# Seed the user's config with the running Plasma version so the module considers the tour
# already seen: the live session should open Graphite, not a tour of Plasma.
# Version from the package database, not from running plasmashell: the binary aborts with
# SIGABRT in a build chroot with no display (Qt needs one), which kills customize_airootfs
# at the last step and takes the whole image with it.
plasma_ver=$(pacman -Q plasma-workspace 2>/dev/null | awk '{print $2}' | cut -d- -f1)
[ -n "$plasma_ver" ] || plasma_ver=6.8.4
install -d -m 0755 -o graphite -g graphite /home/graphite/.config
cat > /home/graphite/.config/plasma-welcomerc <<WELCOME
[General]
LastSeenVersion=$plasma_ver
WELCOME
chown graphite:graphite /home/graphite/.config/plasma-welcomerc

# --- build-time capability gate ------------------------------------------------
[ -x /usr/bin/graphite-studio ] || { echo "GRAPHITE BUILD GATE: graphite-studio binary missing" >&2; exit 1; }
[ -d /usr/share/graphite/tier ] || { echo "GRAPHITE BUILD GATE: no tier marker installed" >&2; exit 1; }
tier_count=$(find /usr/share/graphite/tier -type f | wc -l)
[ "$tier_count" -ge 1 ] || { echo "GRAPHITE BUILD GATE: tier marker directory is empty" >&2; exit 1; }
[ -d /usr/share/graphite/packs ] || { echo "GRAPHITE BUILD GATE: no content packs installed" >&2; exit 1; }
pack_count=$(find /usr/share/graphite/packs -maxdepth 1 -mindepth 1 -type d | wc -l)
[ "$pack_count" -ge 3 ] || { echo "GRAPHITE BUILD GATE: expected at least 3 packs, found $pack_count" >&2; exit 1; }

echo "GRAPHITE BUILD GATE: OK ($pack_count packs, $tier_count tier markers)" >&2
