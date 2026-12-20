#!/usr/bin/env bash
# Maria: keep voice assets on the existing Yandex Disk; VPS only runs synthesis.
set -euo pipefail
REMOTE="${MARIA_YADISK_REMOTE:-axima-yandex:GOOGLE_DRIVE_FULL_ARCHIVE_2026/OMNITITANALEX/Maria/voice}"
WORK="${MARIA_VOICE_WORKDIR:-/run/omnititan-maria}"
MODEL_NAME="${MARIA_VOICE_MODEL_NAME:-ru_RU-irina-medium.onnx}"
if [[ ! "$MODEL_NAME" =~ ^[a-zA-Z0-9_.-]+\.onnx$ ]]; then
  echo "Invalid model filename" >&2
  exit 2
fi
command -v rclone >/dev/null || { echo "rclone not installed" >&2; exit 2; }
command -v python3 >/dev/null || { echo "python3 not installed" >&2; exit 2; }
command -v piper >/dev/null || { echo "piper not installed" >&2; exit 2; }
# Refuse persistent storage: the large model stays on Yandex Disk.
# A single active voice model is cached only in volatile /run.
case "$WORK" in
  /run/omnititan-maria|/run/omnititan-maria/*) ;;
  *) echo "Voice workdir must be under /run/omnititan-maria" >&2; exit 2 ;;
esac
if ! findmnt -T /run -n -o FSTYPE | grep -Eq '^(tmpfs|ramfs)
rclone copyto "$REMOTE/$MODEL_NAME" "$WORK/$MODEL_NAME" --retries 2 --low-level-retries 2
rclone copyto "$REMOTE/$MODEL_NAME.json" "$WORK/$MODEL_NAME.json" --retries 2 --low-level-retries 2
test -s "$WORK/$MODEL_NAME"
test -s "$WORK/$MODEL_NAME.json"
export MARIA_PIPER_MODEL="$WORK/$MODEL_NAME"
export MARIA_HOST=127.0.0.1
export MARIA_PORT="${MARIA_PORT:-8787}"
export MARIA_ALLOWED_ORIGIN="${MARIA_ALLOWED_ORIGIN:-https://ckgspb2004.github.io}"
exec python3 "$(dirname "$0")/maria_speech.py"
; then
  echo "/run is not a volatile filesystem; refusing large persistent download" >&2
  exit 2
fi
mkdir -p "$WORK"
chmod 700 "$WORK"
# Copy only the chosen voice model and its matching config, never the entire archive.
rclone copyto "$REMOTE/$MODEL_NAME" "$WORK/$MODEL_NAME" --retries 2 --low-level-retries 2
rclone copyto "$REMOTE/$MODEL_NAME.json" "$WORK/$MODEL_NAME.json" --retries 2 --low-level-retries 2
test -s "$WORK/$MODEL_NAME"
test -s "$WORK/$MODEL_NAME.json"
export MARIA_PIPER_MODEL="$WORK/$MODEL_NAME"
export MARIA_HOST=127.0.0.1
export MARIA_PORT="${MARIA_PORT:-8787}"
export MARIA_ALLOWED_ORIGIN="${MARIA_ALLOWED_ORIGIN:-https://ckgspb2004.github.io}"
exec python3 "$(dirname "$0")/maria_speech.py"
