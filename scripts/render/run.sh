#!/bin/sh
# Makes every rendered picture on the site again (about ten minutes on an M4 Pro).
# Needs Blender 5.3 and Pillow. Changed somebody's look? figures/bake/run.sh first.
set -e
cd "$(dirname "$0")/../.."
pnpm exec vitest run --config scripts/render/export.config.mts
here=scripts/render; out=$here/out
render() { script=$1; shift; blender -b --factory-startup --python-exit-code 1 -P "$here/$script.py" -- "$@"; }
render event 2880 1800 160 $out/event-wide.png
render event 1200 2400 160 $out/event-tall.png
render campus 2560 1830 128 $out/campus-wide.png
render campus 1200 2400 128 $out/campus-tall.png
render rotunda 2560 1830 256 $out/rotunda-wide.png
render rotunda 1200 2400 256 $out/rotunda-tall.png
python3 $here/web.py
