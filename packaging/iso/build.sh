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

# mkarchiso bind-mounts /dev, /proc and /sys into the install root. A ROOTLESS podman
# cannot do that from a user namespace: it fails with
#   mount: .../airootfs/dev: permission denied  ->  failed to setup chroot
# so escalate to rootful podman for the build only. Passwordless sudo is required;
# the failure mode without it is explicit rather than a confusing mount error.
ENGINE_CMD=("$ENGINE")
if [ "$(basename "$ENGINE")" = "podman" ] &&
   [ "$(podman info --format '{{.Host.Security.Rootless}}' 2>/dev/null)" = "true" ]; then
  sudo -n true 2>/dev/null ||
    { echo "rootless podman cannot mount /dev for mkarchiso, and sudo needs a password" >&2; exit 1; }
  echo "==> rootless podman detected: building with rootful podman (sudo)"
  ENGINE_CMD=(sudo -n podman)
fi

# The app package plus every tier package: the tiers form a dependency chain
# (personal → pro → practice → team → enterprise), so a repo holding only the tier
# named in the package list fails transaction prep with an unsatisfied dependency.
pkg_dirs=("$PKGSRC/graphite-pkg" "$PKGSRC"/tier-*)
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
# Bootloader trees. mkarchiso validates these away before it downloads anything:
# uefi.systemd-boot needs efiboot/loader/entries, bios.syslinux needs syslinux/.
cp -a efiboot syslinux "$WORK/profile/"
[ -f "$WORK/profile/efiboot/loader/entries/graphite.conf" ] ||
  { echo "efiboot entry did not land" >&2; exit 1; }
[ -f "$WORK/profile/syslinux/syslinux.cfg" ] ||
  { echo "syslinux config did not land" >&2; exit 1; }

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

# A stale ISO is worse than no ISO: it boots, the gate reads it, and you spend an hour
# debugging a defect that was fixed two builds ago. Remove any previous image and
# record the start time, so the assertion at the end can only pass for a file this run
# produced.
find "$OUT/iso" -maxdepth 1 -name '*.iso' -delete
BUILD_START=$(date +%s)

# Persist pacman's package cache across builds: mkarchiso reports
# 'Using pacman CacheDir: /var/cache/pacman/pkg/' and that directory is otherwise
# thrown away with the container, making every rebuild re-download ~4 GiB.
mkdir -p "$OUT/pkgcache"

# --- build ----------------------------------------------------------------------
echo "==> building $EDITION in $(basename "${ENGINE_CMD[-1]}")"
# --network=host: rootful podman on this host cannot set up netavark's nftables rules
# ("nft did not return successfully"), and the build needs no container network of its
# own - mkarchiso's pacman wants plain outbound HTTP, which the host already has.
"${ENGINE_CMD[@]}" run --rm --privileged --network=host \
  -v "$ISOSRC:/src:ro" \
  -v "$WORK/profile:/profile:ro" \
  -v "$OUT/repo:/graphite-repo:ro" \
  -v "$OUT/pkgcache:/var/cache/pacman/pkg:rw" \
  -v "$OUT/iso:/out" \
  archlinux:latest bash -euo pipefail -c '
    pacman -Syu --noconfirm --needed archiso >/dev/null
    work=/tmp/graphite-build
    rm -rf "$work"; mkdir -p "$work"
    cp -a /profile "$work/profile"
    mkarchiso -v -w "$work/work" -o /out "$work/profile"
  '

echo "==> build finished"
ISO=$(find "$OUT/iso" -maxdepth 1 -name '*.iso' -newermt "@$BUILD_START" | head -1)
[ -n "$ISO" ] || { echo "FAIL: no ISO newer than this build's start - the image was not produced" >&2; exit 1; }
echo "==> done: $ISO ($(du -h "$ISO" | cut -f1))"
sha256sum "$ISO" | cut -c1-64 | sed 's/^/    sha256 /'
