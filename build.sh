#!/bin/bash
# Build Cube3D.
#   ./build.sh           -> dist/cube3d@andrzej-az.github.io.shell-extension.zip, the release bundle (for
#                           extensions.gnome.org and for installing): plain static imports
#                           (release/extension.js), no development loader or test hook
#   ./build.sh install   -> also installs that bundle for the current user (as a copy)
#   ./build.sh dev       -> links the source folder as the installed extension; its development loader
#                           (extension.js + boot.js) lets ./reload.sh pick up edits without logging out
set -euo pipefail
cd "$(dirname "$0")"
UUID=cube3d@andrzej-az.github.io
EXT=extension/$UUID
D=$HOME/.local/share/gnome-shell/extensions/$UUID
glib-compile-schemas $EXT/schemas

if [ "${1:-}" = dev ]; then
  rm -rf "$D"; ln -s "$(realpath $EXT)" "$D"
  echo "Linked $D -> $(realpath $EXT). Log out and in once (new extension), then use ./reload.sh after each edit."
  echo "Do not use 'gnome-extensions uninstall' on this link: it deletes the source folder's contents. Use: rm $D"
  exit 0
fi

# translation template from the strings in the sources (not shipped)
xgettext --from-code=UTF-8 --language=JavaScript -k_ -kgettext -o extension/po/cube3d.pot \
  --package-name=cube3d $EXT/impl.js $EXT/prefsPage.js $EXT/prefs.js 2>/dev/null || true

# the release tree: the sources without the development loader, with the release loader
STAGE=dist/stage/$UUID
rm -rf dist/stage; mkdir -p "$STAGE/schemas"
for f in "$EXT"/*.js; do
  case "$(basename "$f")" in extension.js|boot.js) ;; *) cp "$f" "$STAGE/" ;; esac
done
cp release/extension.js "$STAGE/extension.js"
cp "$EXT/metadata.json" "$STAGE/"
cp "$EXT"/schemas/*.gschema.xml "$STAGE/schemas/"
EXTRA=()
for f in "$STAGE"/*.js; do
  case "$(basename "$f")" in extension.js|prefs.js) ;; *) EXTRA+=(--extra-source="$(basename "$f")") ;; esac
done
mkdir -p dist
gnome-extensions pack "$STAGE" --force --out-dir dist "${EXTRA[@]}" \
  --schema=schemas/org.gnome.shell.extensions.cube3d.gschema.xml
rm -rf dist/stage
ls -l dist/$UUID.shell-extension.zip

if [ "${1:-}" = install ]; then
  rm -rf "$D"; mkdir -p "$D"
  unzip -q -o dist/$UUID.shell-extension.zip -d "$D"
  glib-compile-schemas "$D/schemas"
  echo "Installed in $D. Log out and in once, then: gnome-extensions enable $UUID"
fi
