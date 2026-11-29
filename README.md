# Cube3D

A desktop cube for GNOME Shell, in the style of the Compiz cube. Every workspace is a face of a 3D prism that shows the real windows exactly where they are. The cube turns endlessly (workspace 4 to 1 and back), you can move it away from you and back, tilt it to look at the top and the bottom, and the windows stay usable on every face.

Version 1.7.12. GNOME Shell 50 and 51, Wayland only.

## What it does

- **Workspaces as faces**, with panels (stock panel, dash-to-panel, docks) and sticky windows on every face. At the nearest zoom the front face is exactly the normal desktop.
- **Live panel on the cube**: while the cube is open and still, the real panel sits on the front face and is clickable there, and everything that opens from it is drawn on the face too, tilted with it: menus, ArcMenu, dash-to-panel's window previews, tooltips, notifications. While the cube moves, copies are drawn instead.
- **Endless rotation**, by workspace shortcuts, by dragging (with inertia and snapping) or by clicking a face or a window on a side face (the cube turns there and the window is activated).
- **Zoom** (the cube moves away from you and back), **tilt**, and a **full cube**: top and bottom drawn with your wallpaper, a colour or an image. The cube can be drawn on your wallpaper, a colour or an image.
- **Animated workspace switching**: normal switches (shortcuts, panel) play as a short cube flight; the workspace shortcuts also wrap from the last workspace to the first. The cube appears first and the workspace switches under it, so panels that list the windows of the workspace change with the flight, not before it; on a busy system the flight takes longer instead of skipping frames.
- **Several monitors**: with "workspaces on primary display only" the cube covers the primary monitor and the other monitors stay as they are; with workspaces on all monitors each monitor shows its own cube and all of them turn together; in the preferences, "Several monitors: Panorama" makes each monitor show the next face along the row (the second monitor shows the workspace after the first one's) and the faces unfold as you zoom out; a click on a window of the other monitor's face scrolls the panorama so that its workspace becomes the active one. "Independent" gives every monitor a cube that turns on its own while the cube is open (a drag, a click or a workspace shortcut turns the cube under the pointer, and that cube's front face becomes the active workspace; closing brings every monitor back to the active workspace).
- **Cube on one monitor only** (preferences, "Show the cube on"): all monitors, the primary monitor only, or the monitor under the pointer when the cube opens; the other monitors stay a normal desktop with their own windows live.
- **Mouse anywhere**: hold `Ctrl+Alt` and drag with the left mouse button, also over windows. From the plain desktop the same gesture turns the desktop as a close-up cube and closes again on release.
- **Separate workspaces per monitor** (preferences, "Monitors"): every monitor has its own workspaces, split by index (with two monitors one has 1, 3, 5, 7 and the other 2, 4, 6, 8), switches them on its own with the workspace shortcuts (the monitor under the pointer), and each monitor's cube shows its own workspaces as faces. It needs workspaces on all monitors and a fixed number of workspaces, and sets both itself when you switch it on: workspaces go to all monitors, and the count becomes the workspaces per monitor (4 by default) times the number of monitors you have, 4 for one monitor and 8 for two. It follows when you plug or unplug a monitor, and restores your GNOME values when you switch the feature off (switching the extension off leaves them as they are, so that a reload does not shuffle your workspaces). GNOME's Overview then shows each monitor only its own workspaces and their windows, and scrolling one monitor's workspaces leaves the other still (also with dash-to-panel); the mouse wheel over the Overview or the top bar switches only the monitor under the pointer. The same feature is being developed on its own as the Monitor Workspaces extension (`../monitor-workspaces`), to be merged back.
- Windows keep working on the cube: type, click, menus, popups, minimize, close, move to another workspace (also by holding a dragged window at the screen edge).

## Install

From the release bundle (`releases/cube3d-<version>/`), unpacked into your extensions folder (`gnome-extensions install` can fail when an older copy is installed as a link):

```bash
D=~/.local/share/gnome-shell/extensions/cube3d@az.local; rm -rf "$D"; mkdir -p "$D" && unzip -q -o cube3d@az.local.shell-extension.zip -d "$D" && glib-compile-schemas "$D/schemas"
```

From the sources:

```bash
./build.sh install
```

Log out and in once (Wayland cannot restart the shell), then:

```bash
gnome-extensions enable cube3d@az.local
```

The Desktop Cube extension (`desktop-cube@schneegans.github.com`) must be disabled; Cube3D refuses to open while it is active.

## Use

| Action | How |
|---|---|
| Open and close the cube | `Super+C` |
| Turn the cube | your workspace shortcuts (`Ctrl+Alt+Left/Right`); drag on empty space or on the wallpaper (half a screen width is one face; a flick coasts) |
| Go to a workspace | any workspace shortcut, or click its face or a window on it |
| Rotate with the mouse anywhere | hold `Ctrl+Alt` (changeable in the preferences, or off) and drag with the left mouse button, also over windows; the press does not reach the application. With the cube closed the gesture turns the desktop as a close-up cube (no zoom-out), drag up or down to look at the bottom or the top; it closes again on release. Open the cube first with `Super+C` to rotate it zoomed out |
| Look at the top and bottom | `Ctrl+Alt+Up` / `Ctrl+Alt+Down` tilt the cube in steps of 45 degrees, up to a straight look at the cap; or drag up or down (turn off "Tilt springs back" to keep the tilt) |
| Zoom | mouse wheel over empty space or a side face, `Ctrl+Alt+minus` and `Ctrl+Alt+equal`, touchpad pinch |
| Cancel and return to the starting workspace | `Ctrl+Super+Escape` |
| Move a window to the next workspace | `Ctrl+Shift+Alt+Left/Right` (wraps), or drag it against the screen edge for about half a second |

All options are in the preferences (`gnome-extensions prefs cube3d@az.local`), in tabs like dash-to-panel's: **Cube** (view and animation), **Appearance** (backdrop, top and bottom), **Monitors** (where the cube shows, several cubes, separate workspaces), **Controls** (shortcuts with clash marks, the mouse modifier, edge drag) and **About** (version, reset to defaults). Search is in the header bar. GNOME's "Reduce animation" switches every animation off.

## Known limits

- Wayland and GNOME 50 and 51 only; fewer than 3 workspaces are shown as a 4-sided cube with duplicate faces.
- Animations for minimize, open and close are off while the cube is open.
- Not verified on real hardware: fractional scaling per monitor, monitors of different heights, hot-plugging a monitor while the cube is open (the cube closes), pinch zoom, touch, printing, drag and drop between faces.
- Only the front face is live; other faces take the first click to turn the cube. A window minimized on a side face stays visible on the cube until it closes.
- Popups on the face are laid out for the flat screen and then shown on the face; a popup that measures itself in a way Cube3D does not cover may still open in the wrong place.
- A plain Escape cannot cancel: Wayland keeps key events away from extensions.
- Opening the Overview with the cube open closes the cube and prints Clutter paint-volume warnings in the log (harmless).
- No licence has been chosen yet.

## Development

`tests/` holds the test harness: a remote-controlled headless GNOME Shell (one or more virtual monitors) with the extension, a helper extension that runs commands inside it (`ext/cube3d-spike@local`) and small GTK test windows. Start it with `M0_MONITORS="1280x800 1280x800" EXTRA=dash-to-panel@jderose9.github.com ./restart.sh` (monitors and extra installed extensions are optional; `M0S` chooses its work folder), then run a test, for example `python3 test_panelonface.py`. Tests that checked earlier designs are kept in `tests/retired/`. `REQUIREMENTS.md` has the requirements, the risk register, the design decisions and the results of every step. `CHANGELOG.md` lists the versions.

`extension.js` is only a loader: it imports `boot.js` with a fresh `?v=<time>` on every enable, and `boot.js` imports `cube.js`, `views.js`, `windows.js`, `decor.js`, `drag.js`, `popups.js`, `input.js` and `impl.js` with the same stamp and mixes the parts into `CubeScene` (`impl.js` loads `sets.js` and `overview.js` the same way), so disabling and enabling picks up edited code without logging out:

```bash
./build.sh dev     # once: the installed extension becomes a link to extension/cube3d@az.local
./reload.sh        # after every edit of a module (not extension.js) or the schema
```

Not covered by the reload: `extension.js` (one line, rarely changes), `metadata.json`, `prefs.js` and `prefsPage.js` (close and reopen the preferences window).

**Careful with `gnome-extensions uninstall`** while the extension is installed as a link (`./build.sh dev`): it deletes the contents of the folder the link points to, that is your source folder. Remove the link itself instead (`rm ~/.local/share/gnome-shell/extensions/cube3d@az.local`) and keep the sources committed.

Hidden debug setting (for bug reports): `debug-open-trace` writes the frames of the opening animation to the journal. Set it with `GSETTINGS_SCHEMA_DIR=extension/cube3d@az.local/schemas gsettings set org.gnome.shell.extensions.cube3d <key> true`.
