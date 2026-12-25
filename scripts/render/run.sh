#!/bin/sh
# Makes every rendered picture and film on the site again; it takes hours.
# Needs Blender 5.3, Python 3 with Pillow and numpy, and ffmpeg. Changed somebody's look? figures/bake/run.sh first.
# A film's frames that are already in out/film are kept, so it can be stopped and gone on with: after changing a scene, take its frames out first.
set -e
cd "$(dirname "$0")/../.."
pnpm exec vitest run --config scripts/render/export.config.mts
here=scripts/render; out=$here/out; mkdir -p $out/film
render() { script=$1; shift; blender -b --factory-startup --python-exit-code 1 -P "$here/$script.py" -- "$@"; }
# Home: the picture, and its twelve seconds (every second frame; web.py has ffmpeg make the ones between)
render roof 2880 1800 160 $out/roof-wide.png
render roof 1200 2400 160 $out/roof-tall.png
FRAMES=0:288:2 render roof 2160 1350 40 $out/film/roof-wide.jpg
FRAMES=0:288:2 render roof 960 1920 40 $out/film/roof-tall.jpg
# the small scenes; the globe among them needs its maps
python3 $here/earth_maps.py
for name in dinner reunion hike talk come; do render cuts 1600 1200 160 $name $out/cut-$name.png; done
render earth 1400 1400 64 $out/cut-planet.png
python3 $here/web.py
