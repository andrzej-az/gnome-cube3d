# Changelog

## 1.8.0 (2026-11-29)

Prepared for extensions.gnome.org.

- New UUID `cube3d@andrzej-az.github.io` (was `cube3d@az.local`, a namespace nobody owns) and homepage https://github.com/andrzej-az/gnome-cube3d. Settings are kept (same settings schema). After updating: log out and in, then `gnome-extensions enable cube3d@andrzej-az.github.io`.
- Licence: GPL-2.0-or-later (`COPYING`, a licence header in every source file).
- No Gdk in GNOME Shell: pictures for the backdrop and the cube caps are decoded with GdkPixbuf, kept as a PNG in `~/.cache/cube3d` and painted by cairo.
- Every timer, idle callback and later is tracked and removed in `disable()`, also the one-shot ones.
- The release bundle (`./build.sh`) has a plain loader with static imports (`release/extension.js`) and no test hook; the development loader with the reload trick (`extension.js`, `boot.js`) is used only by the linked install of `./build.sh dev`. `impl.js` gets all its modules from the loader.
- metadata.json without the `version` field, with `url` and a longer description.

## 1.7.12 (2026-11-27)

- Everything that opens from the panel while it is on the cube's face is drawn on the face too, tilted and scaled with it, and clicked there: GNOME's menus (calendar, quick settings), ArcMenu, dash-to-panel's window previews, tooltips, notifications and OSDs. Popups lay themselves out for the flat screen (while something is on a face, JavaScript asking the panel or a popup where it is on screen gets the flat answer) and are then shown on the face. Replaces the preview shift of 1.7.11. New module `popups.js`.

## 1.7.11 (2026-11-27)

- dash-to-panel's window previews open next to its panel on the cube's face while the cube is open and still, not at the bottom of the screen. They are shifted by as much as the panel's inner edge moved onto the face (their outer frame; dash-to-panel animates the inner one) and are back in place when the cube moves or closes.

## 1.7.10 (2026-11-27)

- The clickable panel from 1.7.9 is now on the cube's side: while the cube is still, the real panel (dash-to-panel, GNOME's top bar) is drawn on the front face exactly where its copy was, and is clickable there; its menus open from there. While the cube moves its copies are used as before. The space panels reserve at the screen edges is held while a panel is on the face, so windows and the work area do not change.

## 1.7.9 (2026-11-27)

- The panels (dash-to-panel, GNOME's top bar) are clickable while the cube is open: whenever the cube is still (after the opening animation, between turns and zooms), the real panels are shown flat at their usual place, over the cube, and the front face hides its copy under them; the other faces keep their copies. While the cube moves, and during switch flights, the copies on the faces are used as before. Before, the real panels were live only with the cube exactly flat (1:1).

## 1.7.8 (2026-11-27)

- Fixed (GNOME 51): at the start of a workspace-switch flight the windows of the old workspace disappeared from its face. GNOME 51 hides them a frame after the switch, which since 1.7.4 happens under the cube, and Cube3D's re-show ran before that. Every window on the cube is now shown again whenever GNOME hides it while the cube is open, unless it is minimized.

## 1.7.7 (2026-11-27)

- Workspace-switch flights are paced by frames: every frame moves the flight on by the time since the last frame, but by a 30th of a second at most. On a busy system the flight now takes longer instead of jumping through a few frames (or showing only the end); at normal speed it keeps its length. Opening, closing, dragging and flinging the cube are unchanged.
- Test harness: runs on GNOME 51 (the test helper declares it), and the test shell has its own cache and state folders.

## 1.7.6 (2026-11-26)

- Overview with separate workspaces and dash-to-panel: scrolling one monitor's workspaces no longer makes the other monitor's strip slide along, and its thumbnail highlight no longer jumps. dash-to-panel replaces the Overview's `_updateWorkspacesViews` on the live object, which bypassed Cube3D's patch; now every strip and thumbnail bar takes its monitor's own scroll position when it is built. Same fix as Monitor Workspaces 0.2.0.

## 1.7.5 (2026-11-26)

- During a workspace-switch flight the face of the old workspace shows a still picture of the panels as they were before the switch, and the real panels stay hidden until the flight ends. Before, the flight started with the real (live) panel on screen, so dash-to-panel's window list still changed the moment the workspace switched, before the cube had visibly turned; the new face keeps the live copy with the new list.

## 1.7.4 (2026-11-26)

- The workspace shortcut with the cube flight: the cube now appears on the old workspace first and the workspace switches under it, once the cube's first frame is on screen. Before, the switch came first and the cube about 150 ms later, so panels that follow the workspace (dash-to-panel's window list with "isolate workspaces") changed before the flight started. Both with separate workspaces (the monitor under the pointer) and without; the shortcut no longer shows GNOME's workspace popup when the flight plays.

## 1.7.3 (2026-11-25)

- Separate workspaces per monitor no longer refuses to start when GNOME has "workspaces on primary display only": it switches that setting off itself, the way it already fixed the workspace count, and remembers the old value (new `prev-primary-only` key) to give it back when the feature is switched off. Before, the toggle could be turned on and silently did nothing. After five failed attempts it stops and says so once.

## 1.7.2 (2026-11-25)

- Fixed: with separate workspaces, the mouse wheel over the Overview (or the top bar) walked through the global workspace order, so every second step switched the other monitor. It now switches only the monitor under the pointer, along its own workspaces, and stops at the first and last one.

## 1.7.1 (2026-11-25)

- Fixed: with separate workspaces, moving the focus to the other monitor and back changed which window was on top (and so which one got the next click). Sticking, unsticking and activating workspaces reshuffled the stacking; the managed windows are now put back in their old order after every change.

## 1.7.0 (2026-11-25)

- With separate workspaces per monitor, GNOME's Overview shows on each monitor only the workspaces that monitor owns (the large strip and the thumbnail bar), and only the windows that belong to each of them. Clicking a thumbnail switches that monitor. New module `overview.js`; it patches private shell classes while the feature is on and restores them when it is off or the extension is disabled.
- In that mode the touch swipe and the Page Up, Page Down, Home and End keys do nothing in the Overview (they would walk through all workspaces).

## 1.6.0 (2026-11-24)

- `cube.js` split into modules: `cube.js` (core: lifecycle, zoom, tilt, rotation, rebuild, about 660 lines), `views.js` (geometry and one cube per monitor), `windows.js` (windows and chrome on the faces), `decor.js` (backdrop, caps, pictures) and `drag.js` (edge drag). No change in behaviour.
- New `boot.js` imports every module with the same version stamp and mixes them into `CubeScene`; `extension.js` only calls it. Needs one logout and login; after that `./reload.sh` reloads all modules, and a new module only needs a line in `boot.js`.
- The package now includes `sets.js` (was missing from `build.sh`).

## 1.4.1 (2026-11-24)

- With separate workspaces per monitor, the workspace shortcut plays the cube flight again, on the switching monitor only (the cube of that monitor opens at the old workspace, flies to the new one and closes); pressing again during the flight goes on to the next workspace.

## 1.4.0 (2026-11-24)

- **Show the cube on** (preferences): all monitors, the primary monitor only, or the monitor under the pointer. Monitors without a cube keep their windows flat and live (also with separate workspaces per monitor); a window dragged between a cube monitor and another one is taken over or released.

## 1.3.0 (2026-11-24)

- **Separate workspaces for each monitor.** With workspaces on all monitors, the real workspaces are divided among the monitors (monitor k owns the workspaces with index mod M = k) and each monitor has its own current workspace; windows of a non-focus monitor's current workspace are made sticky so that they stay visible and usable, everything else is parked on its own workspace. Works with the cube closed (the workspace shortcuts act on the monitor under the pointer) and with the cube: each cube's faces are its monitor's workspaces, turning a cube sets that monitor's workspace, closing keeps every monitor on its own workspace, cancel restores the workspaces the monitors had. A fixed workspace count (a multiple of the number of monitors) is set, and restored when the feature is switched off.

## 1.2.0 (2026-11-24)

- **Independent cubes** (preferences, "Several monitors: Independent"): with workspaces on all monitors each cube turns on its own while the cube is open. The cube under the pointer is the focus cube: a drag, a click on a face and the workspace shortcuts turn it, its front face is the active workspace, and a click on a window of another cube's front face (another workspace) makes that cube the focus cube and activates the window. Zoom and tilt stay shared. Closing the cube turns every cube to the active workspace's face.

## 1.1.0 (2026-11-24)

- **Panorama mode** for several monitors (preferences, "Several monitors"): each monitor shows the next face along the row; the offset unfolds with the zoom, so at 1:1 every monitor is the normal desktop. Windows of a face that is in front on a monitor but belongs to another workspace are second-class like side faces: a click scrolls the panorama to that workspace and activates the window.
- Empty space around each cube is caught by a flat actor limited to its own monitor (a stage-sized cube root used to sit over the other monitor); drags grab on that actor.

## 1.0.0 (2026-11-24)

First release.

- Cube of workspaces with real windows, panels and sticky windows on every face; endless rotation; zoom; tilt; transparent click handling for side faces.
- Full cube: top and bottom (wallpaper, colour or image), selectable backdrop (wallpaper, colour or image), keyboard tilt with `Ctrl+Alt+Up/Down`.
- Animated workspace switching (cube flight) and wrap-around of the workspace shortcuts.
- Multi-monitor: primary-only mode and one cube per monitor when workspaces span all monitors.
- Mouse: modifier (default `Ctrl+Alt`) plus left drag rotates the cube anywhere; from the plain desktop it turns the desktop as a close-up cube and closes on release.
- Preferences with shortcut clash detection, packaged as a shell extension bundle, development loader with reload without logging out.
- Fixed during development: tilt rolled the cube sideways on every workspace but the first; the caps were painted once at full opacity before being hidden; a one-frame flicker when the cube opened on a two-monitor Intel and NVIDIA setup (the caps are now created while the view is still flat and faded in when the camera passes their plane).
