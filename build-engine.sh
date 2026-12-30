#!/bin/sh
set -eu
cd "$(dirname "$0")/engine"
blood check
blood test
blood build --target wasm32-unknown-unknown --emit cdylib -o fieldwork.wasm
cp fieldwork.wasm ../public/fieldwork.wasm
