#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BIN_DIR="$ROOT_DIR/binaries"
TMP_DIR="${TMPDIR:-/tmp}/kazlab-binaries"

SHERPA_ONNX_VERSION="${SHERPA_ONNX_VERSION:-1.13.2}"
ESPEAK_DATA_SOURCES="${ESPEAK_DATA_SOURCES:-https://huggingface.co/csukuangfj/vits-piper-kk_KZ-issai-high https://hf-mirror.com/csukuangfj/vits-piper-kk_KZ-issai-high}"

case "$(uname -m)" in
  arm64 | aarch64)
    SHERPA_PLATFORM="osx-arm64"
    ;;
  x86_64 | amd64)
    SHERPA_PLATFORM="osx-x64"
    ;;
  *)
    echo "Unsupported macOS architecture: $(uname -m)" >&2
    exit 1
    ;;
esac

SHERPA_ARCHIVE="sherpa-onnx-v${SHERPA_ONNX_VERSION}-${SHERPA_PLATFORM}-static.tar.bz2"
SHERPA_URL="${SHERPA_ONNX_URL:-https://github.com/k2-fsa/sherpa-onnx/releases/download/v${SHERPA_ONNX_VERSION}/${SHERPA_ARCHIVE}}"

rm -rf "$TMP_DIR"
mkdir -p "$TMP_DIR" "$BIN_DIR/sherpa-onnx/bin"

if [[ ! -x "$BIN_DIR/sherpa-onnx/bin/sherpa-onnx-offline-tts" ]]; then
  echo "Downloading sherpa-onnx from $SHERPA_URL"
  curl -L --fail --retry 3 -o "$TMP_DIR/$SHERPA_ARCHIVE" "$SHERPA_URL"
  tar -xjf "$TMP_DIR/$SHERPA_ARCHIVE" -C "$TMP_DIR"

  SHERPA_TTS=""
  for candidate in "$TMP_DIR"/sherpa-onnx-*/bin/sherpa-onnx-offline-tts "$TMP_DIR"/sherpa-onnx*/bin/sherpa-onnx-offline-tts; do
    if [[ -f "$candidate" ]]; then
      SHERPA_TTS="$candidate"
      break
    fi
  done

  if [[ -z "$SHERPA_TTS" ]]; then
    echo "sherpa-onnx-offline-tts was not found in $SHERPA_ARCHIVE" >&2
    exit 1
  fi

  cp "$SHERPA_TTS" "$BIN_DIR/sherpa-onnx/bin/sherpa-onnx-offline-tts"
  chmod +x "$BIN_DIR/sherpa-onnx/bin/sherpa-onnx-offline-tts"
else
  echo "sherpa-onnx-offline-tts already exists; skipping download"
fi

if [[ ! -d "$BIN_DIR/espeak-ng-data" ]]; then
  LEGACY_ESPEAK_DIR="$BIN_DIR/models/vits-piper-kk_KZ-issai-high/espeak-ng-data"
  if [[ -d "$LEGACY_ESPEAK_DIR" ]]; then
    echo "Copying espeak-ng-data from local model cache"
    cp -R "$LEGACY_ESPEAK_DIR" "$BIN_DIR/espeak-ng-data"
  else
    ESPEAK_CLONED=""
    for source in $ESPEAK_DATA_SOURCES; do
      echo "Downloading espeak-ng-data from $source"
      rm -rf "$TMP_DIR/model"
      if GIT_LFS_SKIP_SMUDGE=1 git clone --depth 1 "$source" "$TMP_DIR/model"; then
        if [[ -d "$TMP_DIR/model/espeak-ng-data" ]]; then
          ESPEAK_CLONED="1"
          break
        fi
      fi
    done

    if [[ -z "$ESPEAK_CLONED" ]]; then
      echo "espeak-ng-data was not found in configured sources" >&2
      exit 1
    fi

    cp -R "$TMP_DIR/model/espeak-ng-data" "$BIN_DIR/espeak-ng-data"
  fi
else
  echo "espeak-ng-data already exists; skipping download"
fi

echo "kazlab runtime binaries are ready."
