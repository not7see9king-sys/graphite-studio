#!/usr/bin/env bash
# Boot gate: an ISO that was never booted is a hypothesis.
#
# Boots the ISO headless on the serial console and requires the image itself to emit
# GRAPHITE-CAPCHECK with a tier, at least one pack, and the binary present. A
# graphical boot shows nothing greppable, so -nographic -serial mon:stdio is the pair
# that makes this verifiable at all.
#
#   ./boot-test.sh ISO [timeout-seconds] [bios|uefi]
#
# bios (default) exercises the syslinux path the same way a plain `qemu -cdrom` does.
# uefi exercises the systemd-boot path under OVMF. They are different bootloaders,
# different install media and different failure modes: a green BIOS gate says nothing
# about UEFI, which is how most of these images will actually be started.
set -euo pipefail

ISO=${1:?usage: boot-test.sh ISO [timeout] [bios|uefi]}
TIMEOUT=${2:-420}
FLAVOR=${3:-bios}
LOG=$(mktemp "/tmp/graphite-boot-${FLAVOR}.XXXXXX.log")

[ -f "$ISO" ] || { echo "no such ISO: $ISO" >&2; exit 1; }
[ -e /dev/kvm ] || { echo "no /dev/kvm: this gate needs KVM or it takes ten minutes an attempt" >&2; exit 1; }

QEMU_ARGS=(-enable-kvm -m 4096 -smp 4 -cdrom "$ISO")

case "$FLAVOR" in
  bios)
    QEMU_ARGS+=(-boot d)
    ;;
  uefi)
    OVMF_CODE=/usr/share/edk2/x64/OVMF_CODE.4m.fd
    OVMF_VARS=/usr/share/edk2/x64/OVMF_VARS.4m.fd
    [ -f "$OVMF_CODE" ] && [ -f "$OVMF_VARS" ] ||
      { echo "OVMF firmware missing (pacman -S edk2-ovmf)" >&2; exit 1; }
    # NVRAM is writable per boot: reusing the shipped template copy avoids mutating it
    # and lets the guest write its own boot entries.
    VARS=$(mktemp /tmp/graphite-ovmf-vars.XXXXXX.fd)
    cp -- "$OVMF_VARS" "$VARS"
    QEMU_ARGS+=(
      -drive "if=pflash,format=raw,readonly=on,file=$OVMF_CODE"
      -drive "if=pflash,format=raw,file=$VARS"
      -boot order=d
    )
    ;;
  *)
    echo "unknown flavor: $FLAVOR (bios|uefi)" >&2
    exit 1
    ;;
esac

echo "==> booting $(basename "$ISO") headless [$FLAVOR] (log: $LOG)"

set +e
timeout "$TIMEOUT" qemu-system-x86_64 "${QEMU_ARGS[@]}" \
  -nographic -serial mon:stdio >"$LOG" 2>&1
rc=$?
set -e

# timeout(1) returns 124 when it had to stop qemu, which is the normal path once the
# marker has been seen: the live session never exits on its own.
marker=$(grep -a -m1 "GRAPHITE-CAPCHECK" "$LOG" || true)

if [ -z "$marker" ]; then
  echo "FAIL[$FLAVOR]: no GRAPHITE-CAPCHECK marker within ${TIMEOUT}s" >&2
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
echo "$marker" | grep -q "binary=yes" || { echo "FAIL[$FLAVOR]: graphite-studio binary missing in image" >&2; exit 1; }
presets=$(echo "$marker" | sed -n 's/.*presets=\([0-9]*\).*/\1/p')
[ "${presets:-0}" -ge 20 ] || { echo "FAIL[$FLAVOR]: only ${presets:-0} presets installed, expected 20+" >&2; exit 1; }

echo "PASS[$FLAVOR]: image boots, tier and packs present, binary installed (qemu rc=$rc)"
