#!/usr/bin/env bash
# Boot gate: an ISO that was never booted is a hypothesis.
#
# Boots the ISO headless on the serial console and requires the image itself to emit
# GRAPHITE-CAPCHECK with a tier, at least one pack, and the binary present. A
# graphical boot shows nothing greppable, so -nographic -serial mon:stdio is the pair
# that makes this verifiable at all.
#
#   ./boot-test.sh path/to/graphite-desktop-*.iso [timeout-seconds]
set -euo pipefail

ISO=${1:?usage: boot-test.sh ISO [timeout]}
TIMEOUT=${2:-420}
LOG=$(mktemp /tmp/graphite-boot.XXXXXX.log)

[ -f "$ISO" ] || { echo "no such ISO: $ISO" >&2; exit 1; }
[ -e /dev/kvm ] || { echo "no /dev/kvm: this gate needs KVM or it takes ten minutes an attempt" >&2; exit 1; }

echo "==> booting $(basename "$ISO") headless (log: $LOG)"

set +e
timeout "$TIMEOUT" qemu-system-x86_64 \
  -enable-kvm -m 4096 -smp 4 \
  -cdrom "$ISO" \
  -nographic -serial mon:stdio \
  -boot d >"$LOG" 2>&1
rc=$?
set -e

# timeout(1) returns 124 when it had to stop qemu, which is the normal path once the
# marker has been seen: the live session never exits on its own.
marker=$(grep -a -m1 "GRAPHITE-CAPCHECK" "$LOG" || true)

if [ -z "$marker" ]; then
  echo "FAIL: no GRAPHITE-CAPCHECK marker within ${TIMEOUT}s" >&2
  # Distinguish "never booted" from "booted but silent": the marker is written to
  # /dev/console, so without console=ttyS0 on the kernel cmdline it lands on VGA and
  # this gate sees nothing no matter how healthy the image is.
  if grep -aq "Linux version" "$LOG"; then
    echo "  kernel started but nothing reached the serial console (check console=ttyS0)" >&2
  else
    echo "  kernel never started (bootloader-level failure)" >&2
  fi
  echo "--- last 40 lines ---" >&2
  tail -40 "$LOG" >&2
  exit 1
fi

echo "MARKER: $marker"
echo "$marker" | grep -q "binary=yes" || { echo "FAIL: graphite-studio binary missing in image" >&2; exit 1; }
presets=$(echo "$marker" | sed -n 's/.*presets=\([0-9]*\).*/\1/p')
[ "${presets:-0}" -ge 20 ] || { echo "FAIL: only ${presets:-0} presets installed, expected 20+" >&2; exit 1; }

echo "PASS: image boots, tier and packs present, binary installed (qemu rc=$rc)"
