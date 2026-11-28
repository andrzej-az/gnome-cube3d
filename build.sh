#!/bin/bash
# Build the Cube3D extension bundle.   ./build.sh            -> dist/cube3d@az.local.shell-extension.zip
#                                       ./build.sh install    -> also installs it for the current user
#                                       ./build.sh dev        -> link the source folder as the installed extension (no copy)
set -euo pipefail
cd "$(dirname "$0")"
EXT=extension/cube3d@az.local
if [ "${1:-}" = dev ]; then
  # Development: the installed extension IS the source folder; ./reload.sh then picks up edits
  glib-compile-schemas $EXT/schemas
  D=$HOME/.local/share/gnome-shell/extensions/cube3d@az.local
  rm -rf "$D"; ln -s "$(realpath $EXT)" "$D"
  echo "Linked $D -> $(realpath $EXT). Log out and in once (new extension or first time with the loader), then use ./reload.sh after each edit."
  exit 0
fi
# translation template from the strings in the sources
xgettext --from-code=UTF-8 --language=JavaScript -k_ -kgettext -o extension/po/cube3d.pot \
  --package-name=cube3d $EXT/impl.js $EXT/prefsPage.js $EXT/prefs.js 2>/dev/null || true
glib-compile-schemas $EXT/schemas
gnome-extensions pack "$EXT" --force --out-dir dist \
  --extra-source=boot.js --extra-source=cube.js --extra-source=decor.js --extra-source=windows.js \
  --extra-source=drag.js --extra-source=popups.js --extra-source=views.js --extra-source=input.js --extra-source=impl.js \
  --extra-source=sets.js --extra-source=overview.js --extra-source=prefsPage.js \
  --schema=schemas/org.gnome.shell.extensions.cube3d.gschema.xml
ls -l dist/*.zip
if [ "${1:-}" = install ]; then
  gnome-extensions install --force dist/cube3d@az.local.shell-extension.zip
  echo "Installed. On Wayland log out and in once, then:  gnome-extensions enable cube3d@az.local"
fi
