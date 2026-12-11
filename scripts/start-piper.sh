#!/usr/bin/env bash
set -euo pipefail

project_dir="$(cd "$(dirname "$0")/.." && pwd)"
runtime_dir="$project_dir/.voice"
models_dir="$runtime_dir/models"
python="$runtime_dir/venv/bin/python"
voice='zh_CN-huayan-medium'
revision='7e394cbe8861b97c4b4bccbae60f2ce57dcd916f'
model_url="https://huggingface.co/rhasspy/piper-voices/resolve/$revision/zh/zh_CN/huayan/medium"
voice_mode="${1:-}"

if [[ -n "$voice_mode" && "$voice_mode" != '--aligned' ]]; then
  printf '用法：npm run voice [-- --aligned]\n' >&2
  exit 2
fi

mkdir -p "$models_dir"
if [[ ! -x "$python" ]]; then
  base_python="${PIPER_PYTHON:-python3}"
  if [[ -z "${PIPER_PYTHON:-}" ]] && command -v python3.11 >/dev/null; then
    base_python='python3.11'
  fi
  "$base_python" -m venv "$runtime_dir/venv"
fi

if ! "$python" -c 'from importlib.metadata import version; import piper.http_server; assert version("piper-tts") == "1.4.2"' 2>/dev/null; then
  "$python" -m pip install --disable-pip-version-check 'piper-tts[http]==1.4.2'
fi

# The HTTP server must never see a partially downloaded ONNX file.
for file in "$voice.onnx" "$voice.onnx.json"; do
  if [[ ! -s "$models_dir/$file" ]]; then
    temp_file="$(mktemp "$models_dir/$file.XXXXXX")"
    trap 'rm -f "$temp_file"' EXIT
    curl --fail --location --show-error --retry 3 "$model_url/$file" --output "$temp_file"
    mv "$temp_file" "$models_dir/$file"
    trap - EXIT
  fi
done

if [[ "$voice_mode" == '--aligned' ]]; then
  if ! "$python" -c 'import onnx' 2>/dev/null; then
    "$python" -m pip install --disable-pip-version-check 'onnx==1.21.0'
  fi
  exec "$python" "$project_dir/scripts/piper-aligned.py" "$models_dir/$voice.onnx" --port "${PIPER_PORT:-5000}"
fi

exec "$python" -m piper.http_server --host 127.0.0.1 --port "${PIPER_PORT:-5000}" \
  --data-dir "$models_dir" --download-dir "$models_dir" -m "$models_dir/$voice.onnx"
