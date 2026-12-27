# Graphite Desktop — Arch-based editions, Personal to Enterprise

Status: steps 1 and 2 are built and verified. Step 3 (an ISO you can boot) is not started.

## Built so far

| Piece | Where | Verified by |
|---|---|---|
| App package | `packaging/arch/PKGBUILD` | `makepkg` → `graphite-studio-0.9.0beta-1-x86_64.pkg.tar.zst`, 3.9 MB, contents inspected with `pacman -Qlp`, extracted binary launches |
| Tier packages | `packaging/arch/tiers/graphite-tier-{personal,pro,practice,team,enterprise}/PKGBUILD` | practice tier built: 8 legal + 8 PM + 12 vertical preset files under `/usr/share/graphite/packs/`, marker `tier=practice` |
| Pack loader | `src/presets/packs.ts` | 7 unit tests; errors are pack-prefixed, bundled ids can never be shadowed |
| Bundle split | `VITE_BUNDLE_TIER=personal` in the app PKGBUILD | with the var set the legal preset is absent from `dist/`; unset, present — so the packaged binary really is the Personal set |

The Personal tier ships 12 presets compiled in (core, audit, fiction). Pro adds
`nonfiction_pro pro worldbuilding scripts_games` as packs; Practice adds
`legal pm verticals`. Development, tests and CI leave the variable unset and compile
all 67, so the loader is exercised against the full set.


## The shape of the problem

Every IDS (integrated desktop suite) that tried "an edition for everyone" shipped one
ISO per tier and drowned in maintenance. Graphite avoids that with two axes that
multiply cheaply:

1. **Desktop** — one ISO per desktop environment (KDE, GNOME, Hyprland, and the rest),
   inherited from the `~/projects/aos` archiso profile, which already has the profile,
   the six edition files, the containerised build and the QEMU boot gate.
2. **Tier** — a *metapackage*, not an ISO. `graphite-tier-*` installed at first boot or
   at provisioning time decides which content packs and features are present.

So the matrix is 6 ISOs and 5 metapackages, not 30 images. A user on KDE Enterprise and a
user on Hyprland Personal run the same binary, the same graph engine and the same file
format; only the installed packs differ.

## The ladder

| Tier | Who it is for | What ships | Gate |
|---|---|---|---|
| **Personal** | one writer, free | full app, 48 nodes, core + fiction presets, Slop Gate, Voice DNA, local models, own `~/.graphite` brain | none — this is the whole product, not a crippled demo |
| **Pro** | working author | + Pro packs (`pro/*`): series canon vault, batch novel audit, KDP/EPUB publishing, model voice bake-off, investigative RAG desk, screenplay season bible | content pack |
| **Practice** | one professional in a vertical | + one vertical pack (`legal/*`, `pm/*`, `verticals/*`): contradiction audit, litigation chronology, privileged/PII discovery, deposition impeachment, contract playbook redline; or PM: sprint/kanban command, RAID rollup, postmortem RCA | content pack |
| **Team** | 3–25 seats | + shared memory banks, shared preset library, seat management, invoice/billing exports | server-side (Seat service) |
| **Enterprise** | 25+ or regulated | + SSO/OIDC, policy file (`/etc/graphite/policy.json`), fleet update channel, audit log export, air-gapped mirror | server-side + policy |

"Everything in between" is the vertical packs: the 67 presets in this repo already
encode accounting, real estate, HR, sales, health intake, journalism/FOIA, e-commerce
compliance. An edition is a selection of packs, not new code.

## Gating: packs, not promises

The earlier licence verifier in this repo accepted any 16-character signature, and a
client-side tier check is only marginally better — the binary is the user's. So:

- **Client-side gating is for content**: which JSON packs are installed. Bypassing it
  reveals presets the user could have typed themselves, and nothing else.
- **Real gating is server-side**: seats, SSO, audit log, fleet channel. Those cannot be
  faked because the value *is* the server.
- The app never phones home to check a tier. An offline Studio is a complete Studio.

## Packaging

```
pkgbuilds/
├── graphite-studio/PKGBUILD          # the app: Tauri/Makepad binary + Bun engine, /usr/bin/graphite-studio
├── graphite-tier-personal/PKGBUILD   # depends=(graphite-studio)
├── graphite-tier-pro/PKGBUILD        # + /usr/share/graphite/packs/pro
├── graphite-tier-practice/PKGBUILD   # + one vertical pack, chosen by provides=
├── graphite-tier-team/PKGBUILD
└── graphite-tier-enterprise/PKGBUILD
profile/editions/<de>.x86_64          # reuse aos editions, add the tier metapackage
test/boot-test.sh                     # reuse aos gate: serial console -> login -> capability marker
```

The capability marker is emitted by the image, not typed into the gate: a oneshot unit
writes `GRAPHITE-CAPCHECK: OK tier=<t> packs=<n>` to `/dev/console`, and the gate greps
for it. An ISO that was never booted is a hypothesis.

## Order of work

1. `graphite-studio` PKGBUILD that installs the existing build and launches it on a
   stock Arch box. Gate: `makepkg -si` then the app opens and loads a preset.
2. Tier metapackages over content packs only. Gate: `pacman -Qi graphite-tier-practice`
   shows the pack files on disk and the app lists exactly those presets.
3. One ISO (KDE) from the aos profile with Graphite preinstalled. Gate: `boot-test.sh`
   reaches the capability marker and the app launches from the live session.
4. Then, and only then, the remaining desktops.

## Step 3 result: the ISO boots (verified 2026-12-26)

`packaging/iso/` holds a complete archiso profile; `./build.sh kde <outdir>` produces
`graphite-desktop-<date>-x86_64.iso` and refuses to report success for an image it did
not produce. `./boot-test.sh <iso>` boots it headless on the serial console and reads a
marker the image itself emits.

```
MARKER: GRAPHITE-CAPCHECK: OK tier=practice tiers=personal,practice,pro packs=7 presets=53 binary=yes
PASS: image boots, tier and packs present, binary installed
```

Image: `graphite-desktop-2026.12.26-x86_64.iso`, 2.2 GB, sha256 `2a3dd5c6…dbcaf4`.

Proven by that run: BIOS/syslinux boot, the archiso initramfs hook, squashfs mount,
switch root, `multi-user.target`, tier markers for every installed tier, 7 pack
directories, 53 presets, and the `graphite-studio` binary present in the image.

**Not yet proven:** UEFI boot and the graphical session were unproven in that first run; both
are proven below.

## Gates (final state, verified 2026-12-26)

`packaging/iso/` holds a complete archiso profile. `./build.sh kde <outdir>` produces
`graphite-desktop-<date>-x86_64.iso` and refuses to report success for an image it did not
produce. Three gates then decide:

| Gate | Command | Requires |
|---|---|---|
| A · BIOS | `boot-test.sh ISO 420 bios` | `GRAPHITE-CAPCHECK` with `binary=yes`, 20+ presets |
| A · UEFI | `boot-test.sh ISO 420 uefi` | same marker, under OVMF |
| B · GUI | `gui-test.sh ISO 600 out.ppm` | `GRAPHITE-GUICHECK` with a real session and `app=yes`, then a QMP screendump measured for colour and luma |

Latest passing image: `graphite-desktop-2026.12.26-x86_64.iso`, 2.2 GB,
sha256 `d19bb4c4…4bd7c3`.

```
PASS[bios]: image boots, tier and packs present, binary installed
PASS[uefi]: image boots, tier and packs present, binary installed
MARKER: GRAPHITE-GUICHECK: OK dm=sddm session=x11 app=yes render=gpu missing_libs=0
PASS[gui]: image reached a desktop and rendered it
```

OCR of the resulting frame reads `[+] Graphite Studio` and nothing else of KDE: the live
session autologins as `graphite`, starts Plasma, opens the product, and does not show the
Welcome tour.

**Fixed defect — the app, not the image.** The window used to open onto
`Could not connect to localhost: Connection refused`. That was WebKit failing to load a
page, not an API call: `tauri.conf.json` sets `devUrl: http://localhost:1420`, and Tauri v2
serves the embedded frontend only when `tauri/custom-protocol` is enabled — a feature the
PKGBUILD never enabled, because it compiles with plain `cargo build --release` instead of
`tauri build --release` (the CLI's rust-lld link fails on `ring_core_*` symbols). Every
packaged build therefore shipped a binary that could never render its UI.

`src-tauri/Cargo.toml` now declares `custom-protocol = ["tauri/custom-protocol"]`
(deliberately not in `default`, so `tauri dev` keeps Vite HMR) and the packaging build
enables it. Evidence: binary 12,050,752 -> 12,560,248 bytes, and OCR of the live session
reads the app's own onboarding step - `STEP 1 OF 6 - THE BIG PICTURE / A Visual Workbench
That Flows Left to Right / Skip Tour` - where it previously read a connection error.

### What the profile cost to get right

Each of these failed a build or a boot in a way that named the wrong cause:

| Symptom | Actual cause |
|---|---|
| 3 validation errors before any download | bootmodes need their trees: `efiboot/loader/entries`, `syslinux/`, and the `syslinux` package |
| `mount …/airootfs/dev: permission denied` | rootless podman cannot bind-mount into the chroot; escalate to rootful |
| `netavark: nftables error` | rootful podman's network backend is broken here; use `--network=host` |
| `failed to synchronize all databases` + 404 | no global `SigLevel`; needs `Required DatabaseOptional` |
| `unable to satisfy graphite-tier-pro` | the local repo carried one tier, not the whole chain |
| `conflicting files … /usr/share/graphite/tier` | tiers must own distinct marker paths |
| serial log stops at the ISOLINUX banner | no `console=ttyS0` on the kernel cmdline |
| `mounting '' on real root` | hook list without hook scripts: `mkinitcpio-archiso` missing from packages |
| `Failed to start Switch Root` | hook scripts without the hook list: the profile must ship `mkinitcpio.conf.d/archiso.conf` |
| `Please enter the new timezone` | `systemd-firstboot` prompts on the console and blocks `multi-user.target` |
| `tier=/bin/bash …` in the marker | `%s` is a systemd specifier ("user's shell") expanded inside a unit file |

## Honest unknowns

- **Text rendering on first boot**: a live ISO with no user fonts renders the canvas
  poorly. The image must ship the font set the themes name, or the first impression is
  wrong.
- **GPU**: the canvas wants a GPU. A live ISO on a VM will look different from bare
  metal; the boot gate can assert presence of a render node but not that the frame rate
  is acceptable.
- **Licence posture**: shipping Arch + Arch repos to enterprises means AUR-free,
  signature-checked packages only. Enterprise customers will ask.
