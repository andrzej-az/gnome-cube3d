# Cube3D

A desktop cube for GNOME, in the spirit of the old Compiz cube.

Your workspaces become the sides of a 3D cube. Each side shows your real windows, right where you left them, and they keep working: you can type, click and use menus while the cube is open. Spin the cube to move between workspaces, pull it away to see more of it, or tilt it to look at the top and bottom.

Works on GNOME 50 and 51.

## Features

- **Your desktop as a cube.** Every workspace is one side, with its windows, panels and docks. Close up, the front side looks exactly like your normal desktop.
- **Spin it any way you like.** Use your usual workspace shortcuts, drag the cube with the mouse, or click a side to jump there. It turns endlessly: after the last workspace comes the first again.
- **Zoom and tilt.** Move the cube away and back with the mouse wheel or a touchpad pinch, and tilt it to see the top and bottom. The top, bottom and background can show your wallpaper, a colour or a picture.
- **Animated workspace switching.** Every workspace switch plays as a short spin of the cube, even when the cube is closed.
- **Your panel stays usable.** While the cube is open and still, your panel (including dash-to-panel) sits on the front side and works as usual. Menus, ArcMenu and window previews open right there on the cube.
- **Rotate from anywhere.** Hold `Ctrl+Alt` and drag with the mouse, even over windows. From a closed desktop this gives a quick close-up spin that ends when you let go.
- **Several monitors.** Choose whether all monitors turn together, show the next workspace along like a panorama, or each get their own cube. The cube can also appear on one monitor only.
- **Separate workspaces for each monitor** (optional). Each monitor gets its own set of workspaces and switches them on its own. GNOME's Overview then shows each monitor only its own workspaces.

## Install

From extensions.gnome.org, or from a release bundle:

```bash
D=~/.local/share/gnome-shell/extensions/cube3d@andrzej-az.github.io
rm -rf "$D"; mkdir -p "$D" && unzip -q -o cube3d@andrzej-az.github.io.shell-extension.zip -d "$D" && glib-compile-schemas "$D/schemas"
```

From the sources: `./build.sh install`.

Then log out and back in, and turn it on:

```bash
gnome-extensions enable cube3d@andrzej-az.github.io
```

If you use the Desktop Cube extension, turn it off first; the two cannot run together.

## How to use it

| To do this | Do this |
|---|---|
| Open or close the cube | `Super+C` |
| Spin to the next workspace | `Ctrl+Alt+Left` / `Ctrl+Alt+Right`, or drag on an empty spot |
| Go to a workspace | Click its side, or a window on it |
| Rotate with the mouse anywhere | Hold `Ctrl+Alt` and drag |
| Look at the top or bottom | `Ctrl+Alt+Up` / `Ctrl+Alt+Down`, or drag up or down |
| Zoom | Mouse wheel, touchpad pinch, or `Ctrl+Alt+minus` / `Ctrl+Alt+equal` |
| Go back to where you started | `Ctrl+Super+Escape` |
| Move a window to the next workspace | `Ctrl+Shift+Alt+Left/Right`, or hold it against the screen edge |

Everything can be adjusted in the settings (`gnome-extensions prefs cube3d@andrzej-az.github.io`): the look of the cube and its animations, the background, top and bottom, how it behaves with several monitors, and the shortcuts. If you have "Reduce animation" turned on in GNOME, the cube follows it.

## Good to know

- Only the front side of the cube takes clicks directly. Clicking a window on another side first turns the cube there.
- With fewer than three workspaces, the cube still has four sides and some repeat.
- Open, close and minimize animations are paused while the cube is open.
- Not tried yet: fractional scaling, monitors of different heights, touchscreens.

## Licence

GPL-2.0-or-later, like GNOME Shell. See `COPYING`.

Developer notes are in `DEVELOPMENT.md`.
