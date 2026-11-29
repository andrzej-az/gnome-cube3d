#!/bin/bash
# Starts an isolated headless GNOME Shell with the spike extension. Usage: run_shell.sh <workdir>
set -e
W=$(realpath "$1"); mkdir -p "$W"/{cfg,data/gnome-shell/extensions,run}
HERE=$(cd "$(dirname "$0")" && pwd)
ln -sfn "$HERE/ext/cube3d-spike@local" "$W/data/gnome-shell/extensions/cube3d-spike@local"
if [ -n "${M0_PACKAGED:-}" ]; then
  # install the built zip the way the extension installer does: unpack and compile the schemas
  rm -rf "$W/data/gnome-shell/extensions/cube3d@andrzej-az.github.io"
  mkdir -p "$W/data/gnome-shell/extensions/cube3d@andrzej-az.github.io"
  unzip -q -o "$M0_PACKAGED" -d "$W/data/gnome-shell/extensions/cube3d@andrzej-az.github.io"
  glib-compile-schemas "$W/data/gnome-shell/extensions/cube3d@andrzej-az.github.io/schemas"
else
  ln -sfn "$HERE/../extension/cube3d@andrzej-az.github.io" "$W/data/gnome-shell/extensions/cube3d@andrzej-az.github.io"
fi
# extension sources from other projects, linked under their folder name and enabled
for src in $M0_LINK_SRC; do
  ln -sfn "$(realpath "$src")" "$W/data/gnome-shell/extensions/$(basename "$src")"
  M0_EXTRA="$M0_EXTRA, '$(basename "$src")'"
done
for u in $M0_EXTRA_LINK; do
  for d in /usr/share/gnome-shell/extensions "$HOME/.local/share/gnome-shell/extensions"; do
    [ -d "$d/$u" ] && ln -sfn "$d/$u" "$W/data/gnome-shell/extensions/$u" && break
  done
done
mkdir -p "$W/cfg/glib-2.0/settings"
cat > "$W/cfg/glib-2.0/settings/keyfile" <<KF
[org/gnome/shell]
enabled-extensions=['cube3d-spike@local', 'cube3d@andrzej-az.github.io'${M0_EXTRA}]
disable-user-extensions=false
welcome-dialog-last-shown-version='999'

[org/gnome/desktop/interface]
enable-hot-corners=false
KF
mkdir -p "$W/cache" "$W/state"
export XDG_CONFIG_HOME="$W/cfg" XDG_DATA_HOME="$W/data" XDG_CACHE_HOME="$W/cache" XDG_STATE_HOME="$W/state" GSETTINGS_BACKEND=keyfile
export XDG_DATA_DIRS="$W/data:/usr/local/share:/usr/share"
export M0_DIR="$W/run"
exec dbus-run-session -- gnome-shell --headless --wayland --no-x11 $(for m in ${M0_MONITORS:-1280x800}; do printf -- "--virtual-monitor %s " $m; done) --wayland-display=wayland-m0
