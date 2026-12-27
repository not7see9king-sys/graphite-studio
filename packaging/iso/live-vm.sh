#!/usr/bin/env bash
# Boot the ISO in a real window on the operator's desktop, rather than headless.
#
# This is the interactive counterpart to boot-test.sh and gui-test.sh: same image, same
# virtio GPU, but a GTK window you can click. The session environment has to be passed
# explicitly because this runs from a terminal that inherited no DISPLAY: the desktop
# here is Wayland (wayland-N) with Xwayland alongside, so both are offered and GTK picks
# what it can reach.
#
#   ./live-vm.sh ISO [seconds]
set -euo pipefail

ISO=${1:?usage: live-vm.sh ISO [seconds]}
LIFETIME=${2:-0}
RUN_USER=${RUN_USER:-$(id -un)}
RUNTIME_DIR=/run/user/$(id -u)

has_display=0
[ -n "${WAYLAND_DISPLAY:-}" ] && has_display=1
[ -n "${DISPLAY:-}" ] && has_display=1
if [ "$has_display" -eq 0 ]; then
  # Discover what the logged-in session actually has.
  if ls "$RUNTIME_DIR"/wayland-* >/dev/null 2>&1; then
    export XDG_RUNTIME_DIR="$RUNTIME_DIR"
    export WAYLAND_DISPLAY="$(basename "$(ls "$RUNTIME_DIR"/wayland-* | grep -v '\.lock$' | head -1)")"
  fi
  if ls /tmp/.X11-unix/X* >/dev/null 2>&1; then
    export DISPLAY=":$(basename "$(ls /tmp/.X11-unix/X* | head -1)" | tr -d X)"
  fi
fi

echo "==> display: WAYLAND_DISPLAY=${WAYLAND_DISPLAY:-none} DISPLAY=${DISPLAY:-none}"
echo "==> booting $(basename "$ISO") in a GTK window"

ARGS=(
  -enable-kvm -m 4096 -smp 4
  -machine q35
  -cdrom "$ISO" -boot d
  -vga virtio
  -device qemu-xhci -device usb-tablet
  -display "gtk,zoom-to-fit=on"
  -name "Graphite Desktop"
)

if [ "$LIFETIME" -gt 0 ]; then
  # Bounded run, for when nobody is watching.
  timeout "$LIFETIME" qemu-system-x86_64 "${ARGS[@]}"
else
  qemu-system-x86_64 "${ARGS[@]}"
fi
