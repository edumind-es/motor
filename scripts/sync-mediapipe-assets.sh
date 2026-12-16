#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SRC_DIR="$ROOT_DIR/node_modules/@mediapipe/pose"
DEST_DIR="$ROOT_DIR/public/mediapipe/pose"

if [[ ! -d "$SRC_DIR" ]]; then
  echo "Missing MediaPipe source directory: $SRC_DIR" >&2
  exit 1
fi

mkdir -p "$DEST_DIR"

find "$SRC_DIR" -maxdepth 1 -type f \
  \( -name 'pose*.js' -o -name 'pose*.wasm' -o -name 'pose*.data' -o -name 'pose*.tflite' -o -name 'pose*.binarypb' \) \
  -exec cp -f {} "$DEST_DIR"/ \;

echo "MediaPipe assets synced to $DEST_DIR"
