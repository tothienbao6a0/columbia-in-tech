#!/bin/sh
# Makes the pictures in ../art. They are committed, so this is only needed after changing something here.
# Needs Blender (with a Metal GPU; change scene.py for another) and Python 3 with numpy and Pillow.
#   ./bake.sh                    everything, about 15 minutes
#   ./bake.sh end                one set: linen, open, cup, glass, end or card
#   SAMPLES=64 SCALE=0.5 ./bake.sh end    a quick look
# scene.py models and lights the still lifes, photons.py follows sunlight through the glass,
# linen.py makes the cloth, pack.py writes the files. shared.py is what they agree on.
set -eu
cd "$(dirname "$0")"
WORK=${WORK:-$(mktemp -d)}
export PYTHONDONTWRITEBYTECODE=1
quiet() { "$@" 2>&1 | grep -E 'Error|line [0-9]+' || true; }
size() { awk "BEGIN { print int($1 * ${SCALE:-1}) }"; }
for set in ${1:-linen open cup glass end card}; do
  case $set in
    linen) python3 linen.py; continue ;;
    open) wide=2196 ;; cup) wide=1520 ;; glass) wide=1080 ;; end) wide=1980 ;; card) wide=832 ;;
  esac
  case $set in open|glass|end)
    if [ ! -f "$WORK/$set-spill.npy" ]; then
      [ "$set" != end ] || quiet blender -b -P scene.py -- end height 4 1200 "$WORK"
      for seed in 1 2 3 4; do quiet blender -b -P photons.py -- "$set" "${PHOTONS:-6}" $seed "$WORK" & done
      wait
      quiet blender -b -P photons.py -- "$set" join 0 "$WORK"
    fi ;;
  esac
  for light in sky sun; do quiet blender -b -P scene.py -- "$set" $light "${SAMPLES:-400}" "$(size $wide)" "$WORK"; done
  quiet blender -b -P scene.py -- "$set" shape 32 "$(size $wide)" "$WORK"
  python3 pack.py "$set" "$WORK"
done
