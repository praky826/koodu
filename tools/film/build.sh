#!/usr/bin/env bash
# Builds the pitch film into data/film/ (never committed: the film shows the builders' faces).
#   ./build.sh          everything, about 20 minutes on 4 cores
#   FPS=10 ./build.sh   a quick draft of the whole film, to check a change
#   ./build.sh sound    only the timing and the soundtrack, about a minute
set -euo pipefail
cd "$(dirname "$0")"
OUT=../../data/film
export NODE_PATH="${NODE_PATH:+$NODE_PATH:}$PWD/../../web/node_modules"
PARTS=4
py() { uv run --no-project --python 3.13 --with numpy==2.5.5 --with scipy==1.18.1 python "$@"; }

mkdir -p "$OUT/team" "$OUT/voices"
for n in rohit prakyath saswat; do
  [ -f "$OUT/team/$n.png" ] || { echo "Missing data/film/team/$n.png: see README.md" >&2; exit 1; }
done
[ -d node_modules ] || npm ci --no-audit --no-fund
for f in voices/*.flac; do
  ffmpeg -v error -y -i "$f" -c:a pcm_s16le "$OUT/voices/$(basename "$f" .flac).wav"
done

py timing.py
node render.cjs events
py score.py
# Bring the peaks under the level that phones and video sites distort at.
ffmpeg -v error -y -i "$OUT/score.wav" -ar 48000 -c:a pcm_s16le \
  -af "aresample=192000,alimiter=limit=0.82:attack=3:release=60:level=disabled,aresample=48000" \
  "$OUT/sound.wav"
[ "${1:-}" = sound ] && exit

pids=()
for i in $(seq 0 $((PARTS - 1))); do
  { node render.cjs part "$i" "$PARTS" "${FPS:-60}" && ffmpeg -v error -y -i "$OUT/part$i.mp4" \
    -vf hqdn3d=1.5:1.5:9:9 -c:v libx264 -preset fast -crf 20 -maxrate 18M -bufsize 30M \
    -x264-params aq-mode=3:aq-strength=1.1:deblock=1,1:keyint=120 -threads 1 -pix_fmt yuv420p \
    "$OUT/done$i.mp4"; } &
  pids+=($!)
done
for p in "${pids[@]}"; do wait "$p"; done
for i in $(seq 0 $((PARTS - 1))); do echo "file 'done$i.mp4'"; done > "$OUT/parts.txt"
ffmpeg -v error -y -f concat -i "$OUT/parts.txt" -i "$OUT/sound.wav" \
  -c:v copy -c:a aac -b:a 256k -movflags +faststart "$OUT/koodu-pitch.mp4"
ffmpeg -v error -y -i "$OUT/koodu-pitch.mp4" -vf fps=30,hqdn3d=1:1:4:4 \
  -c:v libx264 -preset fast -crf 24 -maxrate 5M -bufsize 10M \
  -x264-params aq-mode=3:aq-strength=1.1:deblock=1,1:keyint=120 -pix_fmt yuv420p \
  -c:a aac -b:a 160k -movflags +faststart "$OUT/koodu-pitch-share.mp4"
ls -la "$OUT"/koodu-pitch*.mp4
