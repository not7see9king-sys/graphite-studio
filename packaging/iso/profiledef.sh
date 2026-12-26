#!/usr/bin/env bash
# shellcheck disable=SC2034
# Graphite Desktop archiso profile definition.

iso_name="graphite-desktop"
iso_label="GRAPHITE_$(date +%Y%m)"
iso_publisher="Graphite Studio - ${ISO_PUBLISHER:-The Hidden One}"
iso_application="Graphite Desktop live environment"
iso_version="$(date +%Y.%m.%d)"
install_dir="arch"
buildmodes=('iso')
# Order matters: xorriso's -eltorito-alt-boot starts a NEW catalog entry, so the BIOS
# -eltorito-boot must be declared first and the EFI image second. With uefi listed first,
# the BIOS options overwrite entry 1 and the finished ISO carries a single BIOS entry and
# no EFI one - firmware then reports "No bootable option or device was found" even though
# /EFI/BOOT/BOOTx64.EFI and the appended ESP are both present on the media.
bootmodes=('bios.syslinux' 'uefi.systemd-boot')

arch="x86_64"
pacman_conf="pacman.conf"
airootfs_image_type="squashfs"
# zstd over xz: a first boot gate should not wait on xz's dictionary for a 4 GB image
airootfs_image_tool_options=('-comp' 'zstd' '-b' '1M')
file_permissions=(
  ["/etc/shadow"]="0:0:400"
  ["/etc/gshadow"]="0:0:400"
  ["/root"]="0:0:750"
  ["/root/customize_airootfs.sh"]="0:0:755"
  ["/usr/local/bin/graphite-capcheck.sh"]="0:0:755"
)
