#!/bin/bash
# Reload Cube3D in the running session after a code change (no logout): works because extension.js
# imports the other modules with a fresh version number on every enable.
cd "$(dirname "$0")"
glib-compile-schemas extension/cube3d@andrzej-az.github.io/schemas
gnome-extensions disable cube3d@andrzej-az.github.io; sleep 1; gnome-extensions enable cube3d@andrzej-az.github.io
sleep 1; gnome-extensions info cube3d@andrzej-az.github.io | grep -E "Enabled|State"
