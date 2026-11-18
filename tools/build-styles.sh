#!/bin/sh
# Rebuilds the scoped style files from their sources. Edit the .src.css files, then run:
#   sh tools/build-styles.sh
cd "$(dirname "$0")/.." || exit 1
python3 tools/scope-css.py soft tools/rcl-neu.src.css rcl-neu.css
python3 tools/scope-css.py editorial tools/rcl-editorial.src.css rcl-editorial.css
