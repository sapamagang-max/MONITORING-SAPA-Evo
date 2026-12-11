#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SRC_DIR="$ROOT_DIR/backend-rust"
DST_DIR="$ROOT_DIR/../TemPad-SAPA/backend-rust"

if [ ! -d "$ROOT_DIR/../TemPad-SAPA" ]; then
  echo "Folder ../TemPad-SAPA tidak ditemukan."
  exit 1
fi

mkdir -p "$DST_DIR"
cp "$SRC_DIR/Cargo.toml" "$DST_DIR/"
[ -f "$SRC_DIR/Cargo.lock" ] && cp "$SRC_DIR/Cargo.lock" "$DST_DIR/"
cp "$SRC_DIR/.env.example" "$DST_DIR/"
rm -rf "$DST_DIR/src"
cp -R "$SRC_DIR/src" "$DST_DIR/src"

echo "Sinkronisasi backend-rust -> ../TemPad-SAPA/backend-rust selesai."
