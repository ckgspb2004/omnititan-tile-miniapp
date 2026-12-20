#!/usr/bin/env bash
# Start Maria TTS with voice assets stored on Yandex Disk and volatile local cache.
set -euo pipefail
REMOTE="${MARIA_YADISK_REMOTE:-axima-yandex:GOOGLE_DRIVE_FULL_ARCHIVE_2026/OMNITITANALEX/Maria/voice}"
WORK="${MARIA_VOICE_WORKDIR:-/run/omnititan-maria}"
MODEL_NAME="${MARIA_VOICE_MODEL_NAME:-ru_RU-irina-medium.onnx}"
PIPER_BIN="${MARIA_PIPER_BIN:-piper}"
[[ "$MODEL_NAME" =~ ^[a-zA-Z0-9_.-]+\.onnx$ ]] || { echo "Invalid voice model name" >&2; exit 2; }
case "$WORK" in /run/omnititan-maria|/run/omnititan-maria/*) ;; *) echo "Volatile /run workdir required" >&2; exit 2 ;; esac
for cmd in rclone python3 findmnt; do command -v "$cmd" >/dev/null || { echo "Missing $cmd" >&2; exit 2; }; done
command -v "$PIPER_BIN" >/dev/null || { echo "Piper not available" >&2; exit 2; }
[[ "$(findmnt -T /run -n -o FSTYPE)" =~ ^(tmpfs|ramfs)$ ]] || { echo "/run is not volatile" >&2; exit 2; }
mkdir -p "$WORK"
chmod 700 "$WORK"
rclone copyto "$REMOTE/$MODEL_NAME" "$WORK/$MODEL_NAME" --retries 2 --low-level-retries 2
rclone copyto "$REMOTE/$MODEL_NAME.json" "$WORK/$MODEL_NAME.json" --retries 2 --low-level-retries 2
test -s "$WORK/$MODEL_NAME" && test -s "$WORK/$MODEL_NAME.json"
export MARIA_PIPER_MODEL="$WORK/$MODEL_NAME"
export MARIA_PIPER_BIN="$PIPER_BIN"
export MARIA_HOST="${MARIA_HOST:-127.0.0.1}"
export MARIA_PORT="${MARIA_PORT:-8787}"
export MARIA_ALLOWED_ORIGIN="${MARIA_ALLOWED_ORIGIN:-https://ckgspb2004.github.io}"
exec python3 "$(dirname "$0")/maria_speech.py"
