#!/bin/sh
# Makes figures.bin again (about a minute).
here=$(cd "$(dirname "$0")" && pwd)
blender -b --factory-startup --python-exit-code 1 -P "$here/build.py" -- "$here/../figures.bin"
