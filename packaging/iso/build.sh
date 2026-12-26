#!/usr/bin/env bash
# Build a bootable Graphite Desktop ISO for one edition, inside a disposable
# container so mkarchiso's root privileges and churn stay off the host.
#
#   ./build.sh [EDITION] [OUTDIR]
#
# Requires: the packages from packaging/arch (graphite-studio) and
# packaging/arch/tiers (graphite-tier-practice) already built. Pass their directory
# as GRAPHITE_PKGS, or let it default to ~/build.
set -euo pipefail
cd "$(dirname "$0")"

EDITION=${1:-kde}
OUT=${2:-dist}
PKGSRC=${GRAPHITE_PKGS:-/home/notseeking/build}
ENGINE=${ENGINE:-$(command -v podman || command -v docker || true)}

[ -f "editions/$EDITION.x86_64" ] || { echo "no edition $EDITION" >&2; exit 1; }
[ -n "$ENGINE" ] || { echo "need podman or docker" >&2; exit 1; }

pkg_dirs=("$PKGSRC/graphite-pkg" "$PKGSRC/tier-practice")
ISOSRC="$PWD"

# --- local repository -----------------------------------------------------------
# Both packages must exist before the ISO is attempted: mkarchiso resolving a
# missing dependency costs a full download cycle to discover.
rm -rf "$OUT/repo"
install -d -m 0755 "$OUT/repo"
for d in "${pkg_dirs[@]}"; do
  found=0
  for f in "$d"/*.pkg.tar.zst; do
    [ -e "$f" ] || continue
    cp "$f" "$OUT/repo/"
    found=1
  done
  [ "$found" -eq 1 ] || { echo "no package in $d - build it first" >&2; exit 1; }
done
[ -f "$OUT/repo/graphite-studio-0.9.0beta-1-x86_64.pkg.tar.zst" ] ||
  { echo "graphite-studio package missing from repo" >&2; exit 1; }
( cd "$OUT/repo" && repo-add -q graphite.db.tar.gz ./*.pkg.tar.zst >/dev/null )

# --- staging tree ---------------------------------------------------------------
WORK="$OUT/staging"
rm -rf "$WORK"
install -d -m 0755 "$WORK/profile"
cp -a profiledef.sh packages.x86_64 pacman.conf editions airootfs "$WORK/profile/"

# Assemble the edition: base packages + this desktop, one file per desktop.
cat packages.x86_64 "editions/$EDITION.x86_64" > "$WORK/profile/packages.x86_64"

# Enable the live check by symlink, the way a package would.
install -d -m 0755 "$WORK/profile/airootfs/etc/systemd/system/multi-user.target.wants"
ln -sf ../graphite-livecheck.service \
  "$WORK/profile/airootfs/etc/systemd/system/multi-user.target.wants/graphite-livecheck.service"
[ -e "$WORK/profile/airootfs/etc/systemd/system/multi-user.target.wants/graphite-livecheck.service" ] ||
  { echo "livecheck enablement did not land" >&2; exit 1; }
chmod +x "$WORK/profile/airootfs/root/customize_airootfs.sh"
bash -n "$WORK/profile/airootfs/root/customize_airootfs.sh" ||
  { echo "customize_airootfs.sh has a syntax error" >&2; exit 1; }

mkdir -p "$OUT/iso"

# --- build ----------------------------------------------------------------------
echo "==> building $EDITION in $(basename "$ENGINE")"
"$ENGINE" run --rm --privileged \
  -v "$ISOSRC:/src:ro" \
  -v "$WORK/profile:/profile:ro" \
  -v "$OUT/repo:/graphite-repo:ro" \
  -v "$OUT/iso:/out" \
  archlinux:latest bash -euo pipefail -c '
    pacman -Syu --noconfirm --needed archiso >/dev/null
    work=/tmp/graphite-build
    rm -rf "$work"; mkdir -p "$work"
    cp -a /profile "$work/profile"
    mkarchiso -v -w "$work/work" -o /out "$work/profile"
  '

echo "==> done: $(ls -1 "$OUT"/iso/*.iso 2>/dev/null || echo "no ISO produced")"
