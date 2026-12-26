#!/bin/sh
# Emits the live capability marker to /dev/console so the boot gate can read a fact the
# image produced.
#
# This is a script rather than an ExecStart=/bin/sh -c '...' one-liner on purpose: inside a
# unit file systemd expands % specifiers BEFORE the command runs, and %s means "the user's
# shell". A printf format of 'tier=%s ...' therefore reached printf as '/bin/bash' for every
# field, producing a marker line full of paths. Escaping would fix it (%%s); keeping the
# shell logic in a script means nobody has to remember.
set -u

tier=none
for t in enterprise team practice pro personal; do
    if [ -f "/usr/share/graphite/tier/$t" ]; then
        tier=$t
        break
    fi
done

packs=$(ls -1 /usr/share/graphite/packs 2>/dev/null | wc -l | tr -d ' ')
presets=$(find /usr/share/graphite/packs -name '*.json' 2>/dev/null | wc -l | tr -d ' ')
tiers=$(ls -1 /usr/share/graphite/tier 2>/dev/null | tr '\n' ',' | sed 's/,$//')

bins=no
[ -x /usr/bin/graphite-studio ] && bins=yes

printf 'GRAPHITE-CAPCHECK: OK tier=%s tiers=%s packs=%s presets=%s binary=%s\n' \
    "$tier" "$tiers" "$packs" "$presets" "$bins" > /dev/console

exit 0
