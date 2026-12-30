#!/bin/sh
set -eu
cd "$(dirname "$0")/engine"
export BLOOD_NO_VERDICT_CACHE=1
blood check
blood test --engine vm
blood test
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
blood build --target wasm32-unknown-unknown --emit cdylib -o "$tmp/fieldwork.wasm"

# BF-BLOOD. Preserve the adaptation notice even when the module travels alone.
python3 - "$tmp/fieldwork.wasm" <<'PY'
from pathlib import Path
from sys import argv

def packed(data):
    n = len(data)
    encoded = bytearray()
    while n >= 128:
        encoded.append((n & 127) | 128)
        n >>= 7
    return bytes(encoded) + bytes([n]) + data

notices = []
for name in ['beam_power.blood', 'projection.blood']:
    source = Path(name).read_text()
    start = source.index('// BEGIN NOTICE\n') + len('// BEGIN NOTICE\n')
    end = source.index('// END NOTICE', start)
    notices.append('\n'.join(line.removeprefix('//').lstrip()
                             for line in source[start:end].splitlines()))
notice = '\n\n'.join(notices)
with Path(argv[1]).open('ab') as dest:
    dest.write(b'\0' + packed(packed(b'license') + notice.encode()))
PY
chmod 644 "$tmp/fieldwork.wasm"
cp "$tmp/fieldwork.wasm" fieldwork.wasm
cp fieldwork.wasm ../public/fieldwork.wasm
