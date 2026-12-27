#!/usr/bin/env bash
# Gate B: does the image actually reach a desktop, and does it render?
#
# Gate A (boot-test.sh) proves the system boots and the product is installed. It says
# nothing about the graphical stack, because the kernel is logging to a serial console
# and the display is a separate device. This gate boots the same image with a VGA
# adapter, waits for the image's own GRAPHITE-GUICHECK marker, then asks QEMU's monitor
# for a screendump and checks the pixels - so "the desktop came up" is a measured claim.
#
#   ./gui-test.sh ISO [timeout-seconds] [output.png]
set -euo pipefail
cd "$(dirname "$0")"

ISO=${1:?usage: gui-test.sh ISO [timeout] [out.png]}
TIMEOUT=${2:-420}
OUT=${3:-/tmp/graphite-desktop.png}
LOG=$(mktemp /tmp/graphite-gui.XXXXXX.log)
QMP=$(mktemp -u /tmp/graphite-qmp.XXXXXX.sock)

[ -f "$ISO" ] || { echo "no such ISO: $ISO" >&2; exit 1; }
[ -e /dev/kvm ] || { echo "no /dev/kvm: this gate needs KVM" >&2; exit 1; }

echo "==> booting $(basename "$ISO") with a display (log: $LOG)"
qemu-system-x86_64 \
  -enable-kvm -m 4096 -smp 4 \
  -cdrom "$ISO" -boot d \
  -display none -vga virtio \
  -serial "file:$LOG" \
  -qmp "unix:$QMP,server,nowait" &
QPID=$!
cleanup() { kill "$QPID" 2>/dev/null || true; wait "$QPID" 2>/dev/null || true; }
trap cleanup EXIT

deadline=$(( $(date +%s) + TIMEOUT ))
marker=""
while [ "$(date +%s)" -lt "$deadline" ]; do
  if grep -aq "GRAPHITE-GUICHECK" "$LOG" 2>/dev/null; then
    marker=$(grep -a -m1 "GRAPHITE-GUICHECK" "$LOG")
    break
  fi
  if ! kill -0 "$QPID" 2>/dev/null; then
    echo "FAIL: qemu exited before the graphical check reported" >&2
    tail -30 "$LOG" >&2
    exit 1
  fi
  sleep 3
done

if [ -z "$marker" ]; then
  echo "FAIL: no GRAPHITE-GUICHECK marker within ${TIMEOUT}s" >&2
  grep -a "GRAPHITE-CAPCHECK" "$LOG" | head -2 >&2 || true
  tail -30 "$LOG" >&2
  exit 1
fi
echo "MARKER: $marker"
# Autologin is the thing being tested, so assert it: a greeter is a rendering success
# and a product failure, and pixels alone cannot tell them apart.
echo "$marker" | grep -qE "session=(x11|wayland)" ||
  { echo "FAIL[gui]: display manager is up but no session started (greeter, not autologin)" >&2; exit 1; }
echo "$marker" | grep -q "missing_libs=0" ||
  { echo "FAIL[gui]: graphite-studio has unresolved shared libraries" >&2; exit 1; }
# The product claim: the image does not merely reach a desktop, it lands on Graphite.
echo "$marker" | grep -q "app=yes" ||
  { echo "FAIL[gui]: session started but graphite-studio is not running in it" >&2; exit 1; }
# ...and the desktop on the seat is ours, not Plasma. Without this a silent fallback to KDE
# would pass every other assertion in this gate.
echo "$marker" | grep -q "desktop=Graphite" ||
  { echo "FAIL[gui]: active session is not Graphite (see desktop= in the marker)" >&2; exit 1; }


# Give the session a moment to paint before the dump; the marker fires as soon as the
# display manager is up, which can precede the first painted frame.
sleep 20

python3 - "$QMP" "$OUT" <<'PY'
import json, socket, sys, time

sock_path, out = sys.argv[1], sys.argv[2]
s = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
s.connect(sock_path)
f = s.makefile("rwb")

def read():
    while True:
        line = f.readline()
        if not line:
            raise RuntimeError("qmp closed")
        msg = json.loads(line)
        if "event" in msg:
            continue

        return msg

read()                                     # greeting
f.write(b'{"execute":"qmp_capabilities"}\n'); f.flush(); read()
f.write(json.dumps({"execute": "screendump", "arguments": {"filename": out}}).encode() + b"\n")
f.flush()
print("qmp:", read())
time.sleep(1)
PY

[ -f "$OUT" ] || { echo "FAIL: screendump produced no file" >&2; exit 1; }

python3 - "$OUT" <<'PY'
import sys
from PIL import Image

path = sys.argv[1]
im = Image.open(path).convert("RGB")
px = list(im.getdata())
uniq = len(set(px))
mean = sum(sum(p) for p in px) / len(px) / 3
print(f"screen: {im.width}x{im.height} unique_colours={uniq} mean_luma={mean:.1f}")
if uniq < 200 or mean < 1.0:
    print("FAIL: frame is blank or black - the graphical stack produced no image", file=sys.stderr)
    sys.exit(1)
print("PASS: desktop painted")
PY

echo "PASS[gui]: image reached a desktop and rendered it ($OUT)"
