#!/bin/sh
# Makes public/demo-5/figures/figures.bin again.
here=$(cd "$(dirname "$0")" && pwd)
blender -b --factory-startup --python-exit-code 1 -P "$here/build.py" -- "$here/../../../../../public/demo-5/figures/figures.bin"
