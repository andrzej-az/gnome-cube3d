# Cube3D — GNOME Shell Desktop Cube

Requirements and functional description, v0.1 (draft)

## 1. Purpose

Cube3D is a GNOME Shell extension that presents virtual workspaces as the faces of a 3D prism, in the style of the Compiz Desktop Cube. The user switches workspaces by rotating the cube. Windows stay fully usable while the cube is shown.

## 2. Goals and non-goals

**Goals**
- G1. Each workspace is one face of the cube, showing its real windows at their real positions and sizes.
- G2. Rotation is endless and wraps (…→3→4→1→2→…) with no reverse spin and no visual jump.
- G3. The user can rotate and zoom the cube with mouse, keyboard, touchpad and touch.
- G4. Windows on any visible face stay interactive: focus, type, move, resize, minimize, maximize, close, drag-and-drop, print.
- G5. The extension is stable, low-overhead, and cleanly disables itself without leaving the session broken.

**Non-goals (v1)**
- Other Compiz plugins (wobbly windows, expo, etc.).
- Non-cube geometries (sphere, cylinder, cylinder caps) beyond a stretch goal.
- X11 sessions. Wayland only.
- Multi-monitor. Single monitor only for v1.

## 3. Assumptions and platform

- Target: GNOME Shell 50 and later, Wayland session only. The supported versions are declared in `metadata.json`.
- Single monitor. Behaviour with several monitors is out of scope for v1 (the extension may disable itself or act on the primary monitor).
- Implemented in GJS/JavaScript against Mutter/Clutter. Heavy math or shaders are optional and added only if profiling requires them.
- The user has N ≥ 1 workspaces. GNOME's dynamic workspace mode (an always-present trailing empty workspace) must work.
- Workspaces are arranged horizontally for the cube. GNOME's default is vertical, so the extension may switch the layout, or at least map it to rotation order.

## 4. Glossary

| Term | Meaning |
|---|---|
| Face | One workspace, rendered as one side of the prism |
| Cube mode | The state in which the 3D view is visible or animating |
| Flat mode | Normal GNOME desktop, no cube (default) |
| Front face | The face currently facing the viewer |
| Yaw | Rotation about the vertical axis (switches workspaces) |
| Pitch | Tilt about the horizontal axis (look up or down) |
| Zoom | Camera distance from the cube |

## 5. Functional requirements

### 5.1 Cube geometry and layout

- FR-1. For N workspaces the cube is a regular N-gon prism with N side faces, each face being one workspace. For N = 4 this is a true cube.
- FR-2. N < 3 cannot form a prism. For N = 1 or 2, the extension renders virtual duplicate faces (the faces repeat the workspace pattern) so the rotation still reads as a cube. The default is 4 faces. A setting can choose between "N faces" and "always 4 faces".
- FR-3. Each face has the aspect ratio and pixel size of the monitor's workspace area. Content is rendered in the face's local 2D coordinates, so no window is moved or resized in the face compared with flat mode.
- FR-4. Window layout is preserved. A window's position and size on its face are identical to flat mode. Cube mode never changes `meta_window` geometry. Only the rendering transform is applied.
- FR-5. Everything on a workspace appears on its face:
  - normal, dialog, transient and modal windows, in their stacking order;
  - minimized windows (hidden, as in flat mode);
  - "always on top" windows;
  - "on all workspaces" (sticky) windows. The rule is: whatever is visible on a workspace in flat mode is rendered on that workspace's face, in the same place. A sticky window is therefore visible on every face;
  - fullscreen windows, which fill their face.
- FR-6. The wallpaper or background renders as the background of each face, with optional face tint and optional reflection or glow below the cube.
- FR-7. Panels (top bar, dock or dash, and any other shell panel) follow the same rule as windows: they are drawn on each face exactly as they appear in flat mode, so they rotate with the face. The Activities overview is unchanged and not rendered on the cube.
- FR-8. The cube interior is visible through the faces when they are semi-transparent (setting: face opacity 0–100%, default 100%). Cap faces (top and bottom) show a configurable image or colour.

### 5.2 Rotation and endless switching

- FR-9. The cube rotates around its vertical axis. The state is a continuous yaw angle that accumulates and is never clamped, so rotating past the last workspace continues to the first.
- FR-10. Switching from workspace 4 to workspace 1 rotates forward by one face, not backward through 2 and 3. The shortest path is chosen by default. Switching from 1 to 4 rotates backward. Jumping to a non-adjacent face (for example 1 to 3) uses the shortest angular path.
- FR-11. Rotation ends snapped to a face so the front face is exactly front-on. A snap animation with easing runs after release, with inertia from the release velocity.
- FR-12. The active GNOME workspace is updated as soon as the cube's nearest face changes (or on snap, configurable), so keyboard focus, panel indicators and the workspace API all stay consistent.
- FR-13. Pitch (vertical tilt) is supported within ±90°, with an optional spring back to level. Pitch is cosmetic. Workspaces are only selected by yaw.
- FR-14. Adding or removing a workspace while cube mode is active (dynamic workspaces) rebuilds the geometry with an animation and without a jump in the current front face.
- FR-15. Moving a window to another workspace (for example Shift+Super+arrow, or dragging to a neighbouring face) is supported while the cube is active and animates between faces.

### 5.3 Zoom

- FR-16. Zoom in and out changes the camera distance. Limits: far = the whole cube is visible with margin; near = the front face is exactly flat-mode size (1:1 pixel mapping, no perspective distortion).
- FR-17. At the near limit the display is visually identical to flat mode, so the extension is usable as a normal desktop. Optionally, cube mode ends there and flat mode takes over (setting "auto-flatten at 100%").
- FR-18. Zoom is controlled by: mouse wheel while cube mode is active, a modifier plus wheel, touchpad pinch, touch pinch, and the keyboard (`+`/`-`).
- FR-19. Zoom and rotation can be combined and animate smoothly with easing. All values persist as defaults across sessions (setting).

### 5.4 Interaction with windows (key requirement)

- FR-20. On the front face, and on any face large enough on screen, windows accept pointer and keyboard input exactly as in flat mode. Hit-testing accounts for the 3D transform, so a click lands on the correct window pixel.
- FR-21. Supported interactions on cube faces:
  - click, double-click, scroll, text entry, drag-and-drop within and between apps;
  - window menu, title-bar buttons, maximize, minimize, close, always-on-top;
  - move and resize by title-bar or Alt-drag;
  - application dialogs, including print dialogs, file choosers, popups and tooltips.
- FR-22. Popups and menus (override-redirect or xdg-popup) render attached to their parent window in the same 3D plane.
- FR-23. Minimizing from a cube face animates to the dash or panel, or shrinks on the face. Restoring returns the window to its original face and position.
- FR-24. Window focus, urgency and notifications work as normal, and a window demanding attention can optionally rotate the cube to its face.
- FR-25. Drag a window across a face edge to move it to the adjacent workspace (edge-drag rotates the cube). Drag distance and dwell time are configurable.
- FR-26. Clicking a window on a visible non-front face does both: the window under the pointer is focused and raised, and the cube rotates to bring that face to the front. The click is delivered to the window as a normal click (no lost click). A click on empty face area rotates the cube to that face. A drag on the background or between faces rotates freely.
- FR-27. Live content (video, animation, terminal output) continues to update on all visible faces at the app's own frame rate.
- FR-28. Where input on a heavily skewed face is not reliable, the fallback is to rotate that face toward the viewer on first click. This guarantees the user can always act on a window.

### 5.5 Input and control scheme

Defaults, all configurable:

| Action | Binding |
|---|---|
| Enter or exit cube mode | `Ctrl+Alt+Down` or a configurable shortcut |
| Rotate to next or previous workspace | `Ctrl+Alt+Left` / `Ctrl+Alt+Right` |
| Free rotate | Left-drag on the background or between faces; `Ctrl+Alt+drag` anywhere |
| Pitch | Vertical component of the drag |
| Zoom | Mouse wheel; pinch; `Ctrl+Alt+wheel` |
| Jump to workspace n | `Super+n` or number keys while in cube mode |
| Cancel and return to the current workspace | `Esc` |
| Touchpad | 3-finger horizontal swipe rotates, vertical swipe enters or exits cube mode |
| Touch | 1-finger drag on the background rotates, 2-finger pinch zooms |

- FR-29. Bindings are registered through GNOME Shell's keybinding API and conflicts with existing shortcuts are reported in preferences.
- FR-30. Hot-corner or edge activation is optional.
- FR-31. Enter and exit use an animated transition. The normal desktop zooms out to the cube and zooms back in. This gives the same 1:1 visuals at both ends.

### 5.6 Configuration (preferences UI)

- FR-32. A GNOME preferences page (libadwaita, `prefs.js`) offers:
  - face count mode; face opacity; cap images or colours; reflection on or off;
  - rotation speed, inertia, easing curve, animation duration;
  - zoom limits and default zoom; perspective (field of view);
  - keyboard and gesture bindings;
  - performance mode (see 6.1).
- FR-33. Settings are stored with GSettings (schema `org.gnome.shell.extensions.cube3d`) and applied live without restarting the shell.

### 5.7 Display

- FR-34. Single monitor only. If more than one monitor is connected, the cube works on the primary monitor and other monitors keep their normal content (best effort, not a tested guarantee). Multi-monitor is deferred past v1.
- FR-37. Scaling factors, including fractional scaling, render correctly and are never blurry at 1:1 zoom.

### 5.8 Lifecycle and robustness

- FR-38. Enabling and disabling the extension leaves no leaked actors, signals, timeouts, or modified shell state. This includes lock and unlock, extension updates, and shell restarts.
- FR-39. If anything fails while cube mode is active, the extension falls back to flat mode and logs the error. The session stays usable.
- FR-40. Screen lock, suspend, monitor hot-plug, and workspace reordering during cube mode are handled. Cube mode closes or rebuilds safely.
- FR-41. Accessibility: a "reduce motion" setting (follows GNOME's animations setting) replaces animation with an instant switch, and a keyboard-only path exists for every action.

## 6. Non-functional requirements

### 6.1 Performance
- NFR-1. 60 FPS on integrated GPUs at 1080p with up to 4 faces and about 20 windows. No dropped frames during rotation on common hardware.
- NFR-2. When idle in flat mode, CPU, GPU and memory overhead is negligible. No per-frame work and no live window clones.
- NFR-3. A "performance mode" lowers cost: no reflection, no transparency, reduced effects, and optional render-to-texture caching for faces that are far from the front.
- NFR-4. Input latency in cube mode is no worse than one frame above flat mode.

### 6.2 Quality and compatibility
- NFR-5. Works on Wayland sessions. X11 is not supported.
- NFR-6. Declares supported shell versions and fails to load cleanly on unsupported ones. A version-compat layer isolates private API use.
- NFR-7. No external binary dependencies. Pure extension package, installable from extensions.gnome.org or by file.
- NFR-8. Passes the extension review guidelines (no sync subprocess calls, no unnecessary logging, correct `disable()`).
- NFR-9. Localisable strings (gettext).

## 7. Functional description (user story)

1. The user has four workspaces with windows on each. They press `Ctrl+Alt+Down`. The desktop smoothly zooms out into a cube. The current workspace is the front face and its windows are exactly where they were. The other faces are visible at angle, with their own windows in place.
2. They press `Ctrl+Alt+Right`. The cube turns 90° and workspace 2 becomes front. They keep pressing. After workspace 4, the cube keeps turning in the same direction and shows workspace 1.
3. They scroll to zoom out and see the whole cube, then drag the background to tilt it and look at the top cap. They zoom back in.
4. They click a terminal on the front face and type. They open a print dialog from a document on the face; the dialog appears on the same face. They minimize a window and it animates away. They drag a window to the right edge. The cube turns and the window lands on the next workspace.
5. They press `Esc` or `Ctrl+Alt+Down` again. The cube zooms in to the current workspace and the normal desktop returns with no change to any window.

## 8. Proposed architecture (non-binding)

- **Extension shell** (`extension.js`): enable/disable lifecycle, keybindings, GSettings, state machine (`FLAT → ENTERING → CUBE ⇄ ROTATING → EXITING → FLAT`).
- **Cube scene**: a Clutter actor tree in the shell's `layout_manager` / stage with a perspective camera (`Clutter.Stage.set_perspective`, or a container with a projection transform), plus N face containers placed by rotation and translation about the cube centre.
- **Face content**: the window actors themselves are re-parented or transformed for the duration of cube mode, instead of making clones. This keeps input routing and live content correct. Faces not needed are clipped. Window geometry in Mutter is never changed.
- **Rotation controller**: continuous yaw, pitch and zoom with inertia, snap and wrap-around mapping to workspace index (`index = round(yaw / (2π/N)) mod N`).
- **Input layer**: picking through Clutter transforms, with fallback face-to-front on hard-to-hit faces (FR-28), plus edge-drag detection.
- **Prefs**: libadwaita `prefs.js` and GSettings schema.

## 9. Risks and open questions

See section 12 for the extension-vs-compositor decision that these risks are based on. Likelihood (L) and impact (I) are H/M/L.

| # | Risk | L | I | Mitigation / how to retire |
|---|---|---|---|---|
| R1 | Real window actors transformed in 3D do not receive correct pointer input | **retired** | H | **M0 confirmed** (section 13): pointer and keyboard work on real windows rotated up to 60 degrees and in nested transforms. FR-28 fallback not needed |
| R2 | Windows on other workspaces are hidden by Mutter | M | M | **M0 result:** the extension can call `actor.show()` and the window then renders, gets frame callbacks (60/s) and receives input. Mutter hides it again on every workspace change, so the extension must re-show after each switch (hook the switch signal, same frame). Remaining risk is flicker and edge cases, not feasibility. Clones stay as a fallback |
| R3 | Mutter or Shell resets or overwrites transforms on window actors (window animations, minimize, map/unmap effects, `sync_position`) | L | H | **M0 result:** transforms on the container survived minimize, unminimize and close, and re-parenting the real actor into a custom face container held for 2 s and more. Rule kept: transform containers, never the window actors. Still untested: map animation, workspace switch animation while in cube mode |
| R4 | Move and resize grabs use screen-space deltas, so they feel wrong on a skewed face | **confirmed** | M | **M0 result:** Super-drag moved the window by exactly the screen dx (+100) at yaw 0, 30 and 60, so on a skewed face the window visually slips under the pointer. Mitigation as planned: move/resize on the front face only, side-face drag = rotate and activate first. Resize was not tested (probe window was not resizable) |
| R5 | Popups, menus, tooltips and transient dialogs are separate window actors and may land outside the face transform | L | M | **M0 result:** a GTK popover is a separate window actor in the same `MetaWindowGroup`, rendered with the same transform, and a click on its button worked at yaw 30. When faces are separate containers, popups must be moved into their parent's face container. File chooser and print dialog still untested |
| R6 | Stale pointer actor after a transform changes without pointer motion (known Clutter behaviour), so hover and cursor shape lag during animation | M | L (not tested) | Force a synthetic pointer re-pick after each animation tick or at snap. Cosmetic |
| R7 | Endless rotation conflicts with GNOME's workspace model (bounded workspace-switch progress, no last-to-first switch) | L | M | **M0 result:** a yaw of 1110 degrees renders pixel-identically to 30 degrees, so an unbounded angle is fine. Own the camera. Keep a virtual yaw that accumulates without limit and map `yaw mod N` to the active workspace. Do not rely on the built-in workspace switch animation, which is what limits Desktop Cube |
| R8 | GNOME Shell internal JS API (private, unversioned) changes between releases | H | M | Only GNOME 50+ is supported. Isolate private API use in one module, pin supported versions in `metadata.json`, add CI smoke test in a nested session |
| R9 | Perspective on the stage affects other shell UI (notifications, modals, OSD) | M | M | Apply perspective to the cube container only (Desktop Cube patches the stage projection per monitor, which is the more invasive route) |
| R10 | Conflict with the installed Desktop Cube extension and other workspace extensions (Forge, Space Bar, worksets) | H | M | Detect Desktop Cube and refuse to enable (or warn). Test with Forge and Space Bar since they change workspace and window behaviour |
| R11 | Input paths other than pointer: touch, tablet, keyboard focus, IME, drag-and-drop across faces | M | M | Cover in M4 acceptance tests. DnD across faces is optional for v1 |
| R12 | Performance with many window clones and live updates | M | M | Cull invisible faces, use performance mode (NFR-3), measure early in M1 |
| R13 | Extension review rules and the "no private API abuse" expectation, if published on extensions.gnome.org | L | L | Not required for personal use. Keep code clean for later |
| R14 | Fractional scaling blur at 1:1 zoom | L | M | Render at native resolution at the near zoom limit |
| R15 | Dynamic workspaces change the face count while the cube is shown | M | L | Rebuild geometry with animation (FR-14) |

**Decisions made**
1. GNOME 50+, Wayland only.
2. Sticky windows and panels render wherever they are visible in flat mode (so on every face where they are visible).
3. Clicking a window on a side face rotates the cube to it and activates the window.
4. Single monitor only for v1.

**Still open**
1. Workspace layout: GNOME's default is vertical. Should the extension force horizontal layout while it is enabled? (Draft: yes.)
2. Dynamic workspaces: should the trailing empty workspace appear as a face? (Draft: yes, as GNOME shows it.)

## 10. Milestones

| Milestone | Content | Done when |
|---|---|---|
| M0 Feasibility spike (**done**, section 13) | In a GNOME 50.5 nested session: a perspective container with the real front-face windows and clones for the others. Check click, scroll, keyboard, popups, move/resize, minimize animation, frame callbacks to clones, wrap-around yaw | Written result for R1 to R5 and R7: extension confirmed, or a switch criterion from 12.5 is met |
| M1 Static cube (**done**, section 14) | N faces from workspaces, perspective camera, enter and exit animation | Windows match flat positions with pixel accuracy |
| M2 Rotation (**done**, section 15) | Keyboard and drag rotation, snap, endless wrap, workspace sync | 4→1→4 works with no reverse spin |
| M3 Zoom and pitch (**done**, section 16) | Wheel, pinch, limits, 1:1 near limit | Zoom-in is identical to flat mode |
| M4 Interaction (**done**, section 17) | Full window interaction, popups, drag across edges, move to workspace | Acceptance criteria 1–6 pass |
| M5 Polish (**done**, section 18) | Prefs UI, multi-monitor, gestures, performance mode, reduce motion | Hardening, review checklist passes |

## 11. Acceptance criteria

1. In cube mode the front face matches flat mode with a pixel diff below the noise threshold at 1:1 zoom.
2. Window geometry reported by Mutter is identical before, during and after cube mode.
3. 4→1 and 1→4 rotate by one face. Ten full turns in one direction need no special handling and show no jump.
4. Zoom range works from the whole-cube view to 1:1. Rotation and zoom combine without glitches.
5. On the front face, the user can type, click, move, resize, maximize, minimize, close, drag and drop, and print.
6. Disable/enable ten times leaves no leaked actors or signals. Shell logs show no errors.
7. 60 FPS rotation with 4 workspaces and about 20 windows on integrated graphics.


## 12. Decision: GNOME Shell extension or compositor-level?

**Decision: build it as a GNOME Shell extension. A compositor-level project is not needed.** M0 (section 10) is still required to confirm the points marked "to verify".

### 12.1 Environment checked

GNOME Shell 50.5 and Mutter 50.5 on Wayland (this machine). Clutter 18 and Cogl 18 GObject introspection files are installed, so an extension can use `Clutter.Actor` transforms, `z_position`, `rotation_angle_*`, pivots and `Clutter.Stage.perspective`.

### 12.2 Evidence from the Mutter 50.5 source

| Question | Finding | Source |
|---|---|---|
| Does Mutter pick (hit-test) rotated or perspective-projected actors? | Yes. `ClutterPickStack` projects each actor's quad with the full 3D matrix and tests it with a ray against two 3D triangles when the quad is not an axis-aligned rectangle | `clutter/clutter/clutter-pick-stack.c` |
| Are surface-local pointer coordinates correct on a transformed window? | Yes. For Wayland surfaces the pointer position sent to the client comes from `clutter_actor_transform_stage_point()`, which solves a projective quad-to-rectangle mapping (Heckbert), so perspective is handled | `src/wayland/meta-wayland-actor-surface.c`, `clutter/clutter/clutter-actor.c` |
| Can an extension apply 3D transforms to the scene? | Yes. Desktop Cube (installed here, version 35, declares GNOME 45 to 51) sets `rotation_angle_y`, `pivot_point_z` and `translation_z` on actors, and can modify projection and view matrices per monitor on Wayland | `desktop-cube@schneegans.github.com/extension.js` |

Conclusion: the pointer path (pick, then surface-local coordinates) supports 3D-transformed real windows. Only the points in 12.3 remain open.

### 12.3 What an extension cannot get for free (to verify in M0)

1. **Other workspaces' windows are hidden by Mutter.** GNOME's own workspace-switch animation uses clones (`WorkspaceAnimationController`) for this reason, and Desktop Cube builds on it. *M0 update:* real actors of other workspaces can be forced visible with `actor.show()` and then render, update and take input, but Mutter hides them again on each workspace change (section 13). Clones are only a fallback.
2. **Prior art is not interactive.** Desktop Cube shows the cube only during the workspace-switch animation and in the overview. It does not provide a persistent cube where you work. Its README lists "no wrap-around" as a main limitation, because it reuses GNOME's bounded workspace-switch progress. Cube3D therefore owns its own camera and yaw (R7) rather than extending that code path.
3. **Real window actors in a persistent 3D scene are unproven.** Nothing found shows someone running normal interactive windows under a perspective transform for a long time. R1 to R5 are exactly this.

### 12.4 Options compared

| Option | Verdict |
|---|---|
| **A. GNOME Shell extension (JS, Clutter)** | **Chosen.** Full access to the scene graph and window actors, live reload is limited on Wayland (re-login needed after install) but development can use a nested session. No packaging of a custom compositor. Risk is concentrated in R1 to R5, which M0 tests |
| B. Fork Mutter and/or GNOME Shell | Not needed. A fork would be needed only if M0 shows that Mutter itself blocks input on transformed windows or keeps other-workspace windows unmapped in a way an extension cannot work around. High maintenance (rebase on every GNOME release, custom packages on Manjaro) |
| C. Different compositor (for example Wayfire or another wlroots compositor with a cube plugin) | Out of scope, because it replaces GNOME Shell instead of extending it (general knowledge, not verified here). Keep only as a last-resort reference for how a compositor routes input through a cube |
| D. New Wayland compositor from scratch | Rejected. Large effort and loses the GNOME session |

### 12.5 Switch criteria (when to reconsider)

Move to option B only if M0 shows at least one of these and no extension-level workaround exists:
- pointer events are not delivered correctly to a real window actor under a perspective transform;
- Mutter re-applies transforms or visibility on window actors every frame so the cube cannot hold them;
- clients on hidden workspaces cannot be kept updating when needed (affects only FR-27, which can be relaxed).

### 12.6 Impact on earlier requirements

- FR-20 and FR-28: M0 showed that input works on real windows at any tested angle, so side faces can use real actors. FR-26 (click rotates the cube and activates the window) stays as the interaction rule you chose. Whether the first click is also delivered to the app is a product decision, no longer a technical limit.
- FR-27 (live content on all faces) is feasible with real actors (60 frame callbacks per second measured on a forced-visible window of another workspace).
- Move/resize stays front face only (R4).
- Add an explicit requirement: Cube3D must detect Desktop Cube and refuse to run alongside it (R10).

## 13. M0 spike results (2026-11-24)

**Verdict: the extension approach is confirmed. None of the switch criteria in 12.5 was met.**

### 13.1 Setup

- Isolated headless GNOME Shell 50.5 on Wayland (`gnome-shell --headless --virtual-monitor 1280x800`), own D-Bus session, own settings (`GSETTINGS_BACKEND=keyfile`), so the real session is untouched.
- Spike extension `tests/ext/cube3d-spike@local` is a remote-control harness (evaluates JS sent by the test scripts, injects pointer and keyboard events through Clutter virtual devices, takes screenshots).
- `tests/probe.py` is a GTK4 test client (undecorated, so surface coordinates equal widget coordinates) with a red target and blue/green corner markers. It logs pointer, button and key events with surface-local coordinates and counts frame callbacks.
- Test scripts: `tests/test_rot.py`, `test_misc.py`, `test_ws.py`, `test_r3r4.py`, `test_r4.py`, `test_reparent.py`. Method: take a screenshot, find the rendered marker position in screen pixels, inject the pointer there, compare the client's reported local coordinates with the known truth.

### 13.2 Results

| Test | Result |
|---|---|
| Baseline (flat) | Pointer at the red target gives exactly (430, 280) in the client |
| Real windows rotated about Y (the whole `window_group`) | Yaw 30: red (427.7, 278.8), blue (19.5, 19.0), green (579.6, 378.6) against truth (430, 280), (20, 20), (580, 380). Error is under 2.5 px and consistent with the centroid of a projected square not being its centre. Yaw 60 also hit the targets. Clicks (press and release) delivered |
| Unbounded yaw | 1110 degrees is identical to 30 degrees (centroid 656, 461 in both) |
| Keyboard | Key event reaches the focused window while rotated |
| Popup (GTK popover) | Separate window actor, child of the same group, rendered with the same transform; click on its button worked at yaw 30 |
| Other-workspace window | Hidden by Mutter (`visible=false`, 0 frame callbacks). After `actor.show()`: visible, 60 frame callbacks per second, correct pointer input. Mutter hides it again after every workspace switch; it stayed visible for at least 2 s when no switch happened |
| Re-parent the real actor into a custom face container | Held (parent unchanged after 2 s). With nested transforms (root yaw 20, face yaw 25) clicks on the three markers gave (427.9, 279.0), (18.7, 19.3), (577.7, 379.1). 60 frame callbacks per second. Moved back to `window_group` cleanly |
| Minimize and unminimize while rotated | Container rotation unchanged (30 to 30), window comes back correctly |
| Close window while rotated | Fine, rotation unchanged |
| Super-drag move on rotated window | Logical position changes by the screen delta (+100) at yaw 0, 30 and 60 |

### 13.3 Findings that change the design

1. Real actors on every face are possible, so the cube does not need clones for side faces. The price is a re-show hook after each workspace change.
2. A face container per workspace works: re-parent the window actors (and their popups) into it and put the 3D transform on the container.
3. GNOME dynamic workspaces remove an empty workspace as soon as its last window leaves it, which shifts indices. Test scripts had to disable dynamic workspaces. Cube3D must handle this (FR-14).
4. `mouse-button-modifier` defaults to Super, not Alt, so Alt-drag does nothing by default.

### 13.4 Not covered by M0 (carry into M1 to M4)

- Window resize under rotation (the probe was not resizable), file chooser and print dialogs, drag-and-drop between windows, touch, tablet, IME.
- Mutter's own map and unmap animations, and GNOME's workspace-switch animation while cube mode is active.
- Stale hover or cursor shape after a transform changes without pointer motion (R6).
- Flicker when re-showing other-workspace actors, behaviour with many windows, performance (NFR-1).
- Real session behaviour with other extensions (Forge, Space Bar, Desktop Cube) enabled (R10). Only an isolated session was used.
- Rotation was only about the Y axis with default perspective. Pitch and zoom were not exercised.

## 14. M1 results: static cube (2026-11-24)

**Verdict: M1 passed. Code is in `extension/cube3d@andrzej-az.github.io` (`extension.js`, `cube.js`, GSettings schema).** Toggle shortcut: `Ctrl+Alt+Down`. Tested in the same isolated headless GNOME 50.5 session as M0, with 4 static workspaces and 5 windows.

### 14.1 What is implemented

- A `CubeScene` that builds a prism with F faces (F = number of workspaces, or 4 when there are fewer than 3, FR-1 and FR-2). Apothem = monitor width / (2 tan(pi/F)). The rotation axis is the cube centre (pivot_point_z = -apothem), so the front face sits exactly on the z = 0 plane.
- One container actor per face, holding a clone of the wallpaper, the real window actors of that workspace in stacking order, and a clone of the top bar. Sticky windows are real on the active workspace's face and clones on the others. Duplicate virtual faces use clones.
- The 3D transform is on the containers only (root: yaw, pitch, zoom; faces: fixed yaw). Window actors are never transformed.
- Painter's-algorithm depth sort of the faces on every yaw change, and faces turned away are hidden (Clutter has no depth buffer for this).
- Animated enter (zoom out and tilt) and exit (snap to the nearest face, return to 1:1), driven by the toggle. A `setView` and a `yaw` setter exist for the later milestones.
- Clean teardown: window actors go back into `window_group` in Mutter's stacking order, with visibility restored.

### 14.2 Measured

| Check | Result |
|---|---|
| Cube at 1:1 (yaw 0, no tilt, no zoom) against the flat desktop | **0 differing pixels** in the body (972,800 compared) and 0 in the top bar |
| After closing the cube against the flat desktop | 0 differing pixels in the body, 50 in the top bar (the clock) |
| Window geometry (`get_frame_rect`) before, during and after | Identical for all 5 windows |
| Real windows on the faces | Persisted in face containers, still fed frames |
| Animated toggle | Enter reached z = -1152 and 12 degrees pitch, exit returned and closed the scene |
| Mutter stack sync with re-parented actors | Works. `sync_actor_stacking` restacks inside whatever parent an actor has, so no workaround needed (read in `compositor.c`) |
| Input in the zoomed-out, tilted cube (real windows of other workspaces' faces, nested transforms) | Delivered to the right window. Marker clicks landed within 3 px of the truth: (428.0, 280.1), (18.9, 19.4), (577.9, 378.7) against (430, 280), (20, 20), (580, 380) on face 1, and similar on face 2 |
| 10 times disable and enable, half of them while the cube was open | No leaked actors: child counts of `uiGroup`, the stage and `window_group` identical before and after, all window actors back in `window_group` |

### 14.3 Findings

1. `global.window_group` is a child of `uiGroup`, not of the stage, so the cube root must be inserted into `window_group.get_parent()`.
2. A `Clutter.Clone` paints its source even when the source has opacity 0. The real top bar can therefore be hidden with `opacity = 0` while clones show it on the faces, and no layout or strut change happens.
3. Clutter printed `clutter_paint_volume_set_width/height/depth` CRITICAL assertions during the enable/disable cycles. They did not appear for enter, render or exit alone. Cause unknown (suspect extension unload while an effect or clone is alive). Track in M5, they must be gone before release.
4. The shell sometimes opens the Overview in the headless session (probably a headless artefact). Tests close it first.

### 14.4 Known limitations of M1 (planned work)

- Panels and docks on the faces are non-interactive clones while the cube is open (see 14.5). Making them clickable on the front face is planned for M4.
- Windows created, closed or moved to another workspace while the cube is open are not picked up (M2 and M4, FR-14 and FR-15).
- No rotation control yet beyond the `yaw` property, and no snap, inertia, wrap-around mapping to workspaces or keyboard and mouse control (M2).
- Zoom and pitch are fixed values from settings (M3).
- Hover state of the real top bar is not mirrored on the clones.

### 14.5 Update: panels and docks on every face (dash-to-panel)

M1 first cloned only the stock `panelBox`, which left dash-to-panel flat on top of the cube. That broke FR-7 and was corrected the same day.

- `CubeScene` now collects every tracked chrome actor that reserves screen space (`Main.layoutManager._trackedActors` with `affectsStruts`, visible and mapped). This covers the stock panel, dash-to-panel and docks. Notifications and other floating chrome are not included and stay flat and live.
- Each face gets a clone of every such actor, placed at its transformed position. The real actors get `opacity = 0` and `Shell.util_set_hidden_from_pick()`, so they cannot be clicked invisibly. Layout and struts are untouched. Both are restored on exit.
- Tested with dash-to-panel 74 (bottom panel) enabled in the isolated session: at 1:1 the cube differs from the flat desktop in **0 pixels**; in the tilted view the panel is drawn on each face and rotates with it; picking at the panel position while the cube is open does not hit the real panel; after exit the real panel is pickable again (70 differing pixels, the clock).
- Not yet tested: dash-to-dock, panels that auto-hide (intellihide) or change while the cube is open, and clicking the panel on the front face (M4).

## 15. M2 results: rotation (2026-11-24)

**Verdict: M2 passed.** Code: `extension/cube3d@andrzej-az.github.io/cube.js` (rotation, workspace sync), `input.js` (pointer), `extension.js` (keyboard). Tested in the isolated headless GNOME 50.5 session with 4 static workspaces and three windows.

### 15.1 What is implemented

- **Endless yaw.** The cube keeps one unbounded angle. Face number k (any integer) maps to face `k mod F` and workspace `(k mod F) mod N`. Shortest path to any face or workspace, ties go forward (FR-9, FR-10).
- **Keyboard.** While the cube is open, GNOME's own `switch-to-workspace-left/right` shortcuts (Ctrl+Alt+Left/Right by default) rotate the cube, and they do not stop at the last workspace. When the cube is closed the original GNOME handler runs unchanged, so flat mode behaves as before (no wrap).
- **Any other workspace switch follows.** Super+n, panel clicks or another extension switching workspace make the cube rotate to that workspace along the shortest path. GNOME's own switch animation is suppressed while the cube is open (`_shouldAnimate` returns false), because it would clone windows and hide the real actors.
- **Workspace sync (FR-12).** The active workspace changes as soon as the nearest face changes, also during a drag.
- **Mouse.** Drag on empty face area, on the cube background or on the wallpaper around it to rotate (half a monitor width = one face). On release the cube coasts with the release velocity (at most 2 faces) and snaps to a face. A click on empty face area rotates to that face.
- **Click on a window of a side face (FR-26).** The cube rotates to that face and the window is activated.
- Re-show hook after every workspace switch for forced-visible windows (M0 finding), the cube exits by snapping to the nearest face.

### 15.2 Measured

| Check | Result |
|---|---|
| Ctrl+Alt+Right x6 from workspace 1 (4 workspaces) | yaw 90, 180, 270, 360, 450, 540; workspaces 2, 3, 4, **1, 2, 3**. The angle only ever increases, no reverse spin |
| Ctrl+Alt+Left x6 back | 450, 360, 270, 180, 90, 0; workspaces 2, 1, 4, 3, 2, 1 |
| Jump by workspace switch from outside | to ws 4: -90 (backwards, shorter); to ws 3: -180; to ws 1: 0; to ws 2: +90 |
| Drag left by 320 px, slowly | exactly one face (yaw 90), workspace 2 |
| Drag right by only 100 px | snaps back, stays on the same face |
| Fast flick (200 px in 100 ms) | coasts one extra face (90 to 180) |
| Two long drags | face 4 to face 6, so it keeps turning past a full revolution |
| Click on empty area of a side face | rotates to it; the face "behind" turns backwards (face -1, workspace 4) |
| Click on window WinB on a side face | cube at face 1, workspace 2, WinB has focus |
| Click on a window on the front face | delivered to the app (press with local coordinates), no rotation |
| Flat mode (cube closed) Ctrl+Alt+Right on the last workspace | stays, GNOME default untouched |
| 10 times disable/enable (half with the cube open) | child counts of `uiGroup`, stage and `window_group` identical, all window actors back in `window_group`, `_shouldAnimate` restored; 0 Clutter CRITICAL messages in this run |

### 15.3 Findings that change the design

1. **Pointer events on Wayland windows never reach Clutter's `captured-event`.** Mutter gives them straight to the client, so an extension cannot observe a click on a window. Solution: windows of every face except the front one are hidden from picking (`Shell.util_set_hidden_from_pick`). A click then lands on the face, `input.js` finds the window under the pointer with the actor's projective transform (`transform_stage_point`) and activates it. Consequence: **the first click on a side-face window is used for rotate and activate and is not forwarded to the app.** The front-face windows stay fully live (decision for FR-26 made: not forwarded).
2. **A pointer drag needs a Clutter grab.** Without `stage.grab(root)` the button release was lost once the faces under the pointer changed visibility and order during the rotation. With the grab, motion and release always arrive.
3. `Clutter.Event.get_source()` returns null in `captured-event` handlers here. Use `global.stage.get_event_actor(event)`.
4. At exactly edge-on (yaw a multiple of the face angle, 4 faces) the neighbour faces are hidden. Side faces are only visible and clickable while the cube is turning or when the cube is tilted and zoomed out.
5. Mutter does not focus windows of a non-active workspace on click, hence the explicit `activate()`.

### 15.4 Test harness notes

- GTK test windows must be launched as non-unique applications, otherwise a second launch of the same app id opens another window in the old instance.
- Hot corners are disabled in the isolated settings, and the Overview has to be closed explicitly a few seconds after the session starts (it opens by itself in the headless session).
- The stale Overview was the cause of several failed drag and click runs earlier in M2. It is a harness artefact, not a cube bug.

### 15.5 Not covered by M2 (planned)

- Drag changes yaw only, no pitch (M3). No wheel or pinch zoom (M3).
- No Escape to cancel, no number keys inside the cube, no hold-and-go repeat tuning (M5).
- Windows created, closed or moved while the cube is open, and dynamic-workspace changes (M4, FR-14, FR-15).
- Dragging a window across a face edge (FR-25), move and resize on side faces, touch and touchpad gestures (M4, M5).
- Visual check of the tilted cube during the drag was not repeated; the geometry is the same as M1.

## 16. M3 results: zoom and tilt (2026-11-24)

**Verdict: M3 passed (pinch implemented but not testable here).** Code: `cube.js` (view state), `input.js` (wheel, pinch, tilt drag), `extension.js` (zoom keys), schema keys.

### 16.1 Definition used

**Zoom means moving the cube away from the viewer and back.** It is a translation of the cube root along the viewing axis (`translation_z`). The camera and its field of view are never changed (checked: `stage.perspective.fovy` is 60 before, during and after every zoom test). Zoom 0 is the nearest position: the front face lies on the z = 0 plane and is the flat desktop. The farthest position is computed so that the whole prism fits in the monitor: `zoomMax = D * (1 / s - 1)` with `D` the camera distance to the z = 0 plane, `s = min(1, 0.85 * width / (2 * circumradius))`. For 4 faces on a 1280x800 monitor that is 460 px.

### 16.2 What is implemented

- **Zoom controls.** Mouse wheel over any area that is not a front-face window (empty face area, background, side faces); `Ctrl+Alt+minus` (away) and `Ctrl+Alt+equal` or `plus` (closer) while the cube is open; touchpad pinch (fingers apart = closer). One wheel notch or key press moves 12% of the range. Keys and wheel animate (180 ms), pinch follows the fingers directly.
- **Limits.** Clamped between 0 and `zoomMax`.
- **Tilt (pitch).** Vertical component of the drag, a full monitor height = 90 degrees, clamped to +-90 (FR-13). After release the tilt springs back to its resting angle (setting `pitch-spring-back`, resting angle `pitch-angle`, default 12). The tilt is faded out towards 1:1 (smoothstep over the first 30% of the range), so that the nearest zoom is exactly flat whatever the tilt.
- **Auto-flatten (FR-17).** Setting `auto-flatten` (default off): zooming in to 1:1 leaves cube mode.
- **Enter and exit animation** now tween zoom and tilt with one timeline; exit snaps yaw and flies back to 1:1 together.
- Settings added: `zoom-out-depth` (now a fraction of the maximum, default 0.85), `zoom-step`, `pitch-spring-back`, `auto-flatten`, `zoom-in`, `zoom-out`.

### 16.3 Measured

| Check | Result |
|---|---|
| Zoom 0 against the flat desktop, user tilt 0, 30 and 80 degrees | **0 differing pixels in the body** each time (top bar differs only at x 3..91, the workspace indicator state, not the cube) |
| Zoom out by key, 10 presses | 55, 110, 166, 221, 276, 331, 386, 441, 460, 460 (clamps at max) |
| Zoom in by key, 10 presses | 405, 350, 294, 239, 184, 129, 74, 18, 0, 0 (clamps at 1:1) |
| Field of view | 60 before and after, `translation_z == -zoom` at every sample |
| Wheel over an empty area | DOWN x3 then UP: 110, 221, 331, then 221 |
| Whole cube at maximum zoom (4 faces, tilt 12) | bounding box of the projected faces inside the monitor with margins of at least 20 px at the tightest (yaw 45: left 261, top 20, right 281, bottom 187), yaw 0: 231, 109, 231, 235 |
| Tilt drag | +200 px gives 12 to 34.5; -300 px gives -21.7; +700 px clamps at 90; yaw unchanged by a vertical drag; after release back to 12 |
| Auto-flatten on, zoom in from 10% to 0 | cube closes, `window_group` restored, desktop identical to the original flat one (0 differing pixels in the body) |
| Click on a front-face window at half zoom and tilt 12 | delivered to the app (press with local coordinates) |

### 16.4 Findings

1. Tilt must be tied to zoom, or the nearest zoom would not be flat. Rule: applied tilt = user tilt x smoothstep(zoom / (0.3 x max)).
2. Wheel and pinch events over a window of the front face are consumed by the app (Mutter bypass, see 15.3), so wheel zoom works over everything except front-face windows. Keyboard zoom works everywhere. If wheel zoom over windows is wanted, the options are a modifier that Mutter handles itself, or hiding front windows from picking while a modifier is held (not done).
3. The maximum zoom depends on the field of view (60 degrees here) and on the face count: more faces give a larger circumradius ratio and a longer zoom range.

### 16.5 Not covered by M3

- Touchpad pinch could not be injected through the virtual devices, so it is implemented defensively (errors are logged) and untested.
- Wheel with a modifier (Ctrl+Alt+wheel, FR-18) is not separate from plain wheel yet. Touch pinch is untested for the same reason.
- Zoom and tilt are not saved between sessions (FR-19).

## 17. M4 results: window interaction, chrome, dynamic workspaces (2026-11-24)

**Verdict: M4 passed, with the gaps listed in 17.5.** Code: `cube.js` (window tracking, rebuild, live chrome, edge drag), `input.js`, `extension.js` (move-to-workspace shortcuts). Tested in the isolated headless GNOME 50.5 session; the M2 and M3 suites were rerun afterwards and still pass.

### 17.1 What is implemented

- **Live window tracking.** Every window actor is adopted on `map` and placed per window: real actor on the face of its workspace (sticky windows: the active workspace's face), clones on every other face that must show it (sticky windows, virtual duplicate faces). Placement is redone on `workspace-changed`, on stick and unstick, on unminimize and on every workspace switch. A closed window is forgotten when its actor is destroyed (FR-14, FR-15).
- **Popups and dialogs** are windows like any other: adopted into the face of their workspace, above their parent. Modal dialogs get focus there.
- **Dynamic workspaces (FR-14).** When the workspace count changes (`workspace-added`, `workspace-removed`, `notify::n-workspaces`) the prism is rebuilt with the new face count and the active workspace stays in front. When the count is unchanged but indices shifted, all windows are relaid out.
- **Move a window to the neighbour workspace (FR-15).** `move-to-workspace-left/right` (Ctrl+Shift+Alt+Left/Right by default) move the focused window and turn the cube, and wrap around the ends while the cube is open. Closed, GNOME's own handler runs.
- **Drag a window to the screen edge (FR-25).** While a window is being moved, resting the pointer in the 6 px edge zone for 450 ms (settings `edge-zone`, `edge-delay`) moves the window to the neighbour workspace and turns the cube; it re-arms after leaving the edge. Releasing at the edge no longer tiles the window: the size and place from before the drag are restored.
- **Live panel on the front face.** At exactly 1:1 and aligned, the real panels (stock, dash-to-panel) are drawn and picked again at the very pixels of their clones, and the clones on the front face are hidden. The clock menu opens with a click. When zoomed or rotating, the clones are used again.
- **Minimized windows** disappear from their face and come back to it on unminimize.
- **Layer per face.** Each face has a window layer between the wallpaper clone and the panel clones.

### 17.2 Measured

| Check | Result |
|---|---|
| New window opened while the cube is open | adopted into the front face, click on it delivered to the app |
| Close a window while open | window and scene entry gone, no errors |
| Move a window to another workspace while open | its actor goes to that face and is shown there |
| Sticky window | real actor on the active face, one clone on each other face; after a workspace switch the real actor and the clones swap; unstick returns to a plain window |
| Minimize and unminimize on the front face | hidden, then back on the same face |
| Panel at 1:1 | pick at the clock returns the real clock button, click opens the calendar menu; at zoom 60 the pick returns the wallpaper clone, no real panel |
| Dynamic workspaces with the cube open | 4 faces to 3 faces and back, windows always on the face of their workspace after the change |
| Only 2 workspaces | 4 faces (2 virtual), windows of workspace 2 appear as clones on the duplicate faces, Ctrl+Alt+Right x5 alternates workspaces 2, 1, 2, 1, 2 with the angle always increasing |
| Edge drag with Super+left drag | right edge: workspace 1 to 2, left edge back, left edge again wraps to the last workspace, right edge wraps back; window size restored to 600x400 each time |
| Move-to-workspace shortcut on the last workspace | window moves to workspace 1 and the cube turns forward (wrap); the left shortcut goes back |
| GTK popover (xdg_popup) at tilt 12 and zoom 40% | adopted into the face, click on its button works |
| GTK file chooser (modal transient dialog) | adopted into the face, has focus, Escape closes it (response -4) |
| Keyboard resize (Alt+F8, then arrows) at 1:1 and zoomed out and tilted | 600x400 becomes 650x430, actor follows, stays in its face |
| 10 times disable/enable, half with the cube open | counts of `uiGroup`, stage and `window_group` identical before and after, all actors back in `window_group` |
| Regression: M2 keyboard, jumps, drag, fling, click to rotate | all unchanged. M3 zoom, tilt, auto-flatten, wheel unchanged |
| Clutter criticals | 0 in the full runs except one `NaN allocation` assertion seen once around a modal dialog (see 17.5) |

### 17.3 Findings that change the design

1. **Mutter lowers every window actor to the bottom of its own parent** whenever the stacking changes (`sync_actor_stacking`). With windows and wallpaper clone as siblings this put the windows under the wallpaper after the first focus change. Fix: a window layer per face.
2. **Hide turned-away faces with opacity and removal from picking, not with `visible = false`.** An unmapped face leaves the clones of its windows (sticky windows, virtual faces) without a valid paint volume and Clutter prints criticals (about 6 per workspace switch).
3. **GNOME's edge-tiling preview** lives in `window_group` and restacks itself relative to the window actor, which now lives in a face; it only printed criticals and was invisible anyway. It is disabled while the cube is open, and a release at the edge restores the window (tiling would otherwise happen silently).
4. **Super+drag arrives as `MOVING | UNCONSTRAINED` (1025).** Mask the flag when matching grab operations.
5. **Workspace removal through the settings emits only `notify::n-workspaces`**, not `workspace-removed`.
6. Mutter hides other-workspace windows again after our handler on `workspace-changed`, so the re-show is repeated shortly afterwards (60 ms).
7. The real panel can be made live again at 1:1 because the cube at 1:1 is pixel-identical to the flat desktop (M1 invariant). No proxy actors are needed.

### 17.4 Behaviour to know

- Minimize, map and close animations are off while the cube is open (GNOME's `_shouldAnimate` is switched off to stop its workspace-switch animation). FR-23's minimize animation is therefore not met.
- Edge-drag moves only to workspace neighbours (with wrap) and does not carry the pointer; the window keeps its x position on the new face.
- Rebuilding for a changed workspace count is instant, without the animation FR-14 asks for.

### 17.5 Not covered or open

- **Pointer resize** (Super and a mouse button) could not be injected: no grab began with virtual devices. Keyboard resize works. Resize deltas are screen-space like move (see R4), so on a skewed face a pointer resize will not follow the pointer exactly. Untested.
- **Print dialog.** `GtkUnixPrint` is not installed and `Gtk.PrintDialog` would go through the desktop portal to the real session, so it was not tested. It is a transient dialog like the file chooser, which works.
- Drag and drop between windows on different faces, touch, tablet, IME.
- One `clutter_actor_set_allocation_internal: assertion '!isnan(...)'` critical was seen once, near a modal dialog opening (GNOME dims the parent window). Not reproduced; track it in M5.
- Sticky window clones are painted above the real windows of their face (stacking order is not mirrored).
- Dash-to-dock, auto-hiding panels, panels that change while the cube is open.
- Number-key jumps, Escape to cancel, saved zoom and tilt, preferences UI (M5).

## 18. M5 results: preferences, hardening, packaging (2026-11-24)

**Verdict: M5 passed for what could be tested. Version 0.5.0 builds as an installable bundle.** Code: `prefs.js`, `prefsPage.js`, `extension.js`, `cube.js`; `build.sh`; `README.md`.

### 18.1 What was added

- **Preferences window** (libadwaita, `prefsPage.js` plus the thin `prefs.js`): shortcuts (toggle, zoom in, zoom out, cancel), opening zoom, zoom step, tilt, tilt spring-back, remember zoom, leave the cube at 1:1, open and close duration, edge width and delay for window dragging. Shortcut entries are validated and compared with GNOME's shortcut schemas and with each other; clashes are marked and explained in a tooltip (FR-29, FR-32, FR-33). Settings apply live.
- **Defaults without clashes.** The checker found that the first defaults collided with GNOME's own: `Ctrl+Alt+Down` is `switch-to-workspace-down`, `Ctrl+Alt+Escape` is `cycle-panels`. The defaults are now `Super+C` (open and close) and `Ctrl+Super+Escape` (cancel), both free.
- **Cancel (FR-29).** `cancel-cube` rotates back to the workspace the cube was opened on and closes.
- **Remember zoom (FR-19).** Zoom (and tilt when it does not spring back) is saved when the cube closes.
- **Reduce motion (FR-41).** With GNOME animations off, opening, closing, rotation, zoom and tilt jump instead of animating.
- **Guards (FR-40).** The cube closes at once, without animation, on monitor changes, when the screen locks and when the Overview opens; it refuses to open while the Overview or the lock screen is up, with more than one monitor (notification), and while the Desktop Cube extension is active (notification, R10).
- **Packaging.** `./build.sh` makes `dist/cube3d@andrzej-az.github.io.shell-extension.zip` (about 18 KB) and a translation template `extension/po/cube3d.pot`; `./build.sh install` installs it for the user.

### 18.2 Measured (isolated headless GNOME 50.5)

| Check | Result |
|---|---|
| `Super+C` opens and closes the cube | yes |
| `Ctrl+Super+Escape` after rotating two faces | back on the starting workspace, cube closed |
| Zoom remembered | zoom to 0.30 of the range, close, reopen: 0.30; with remembering off: opening zoom 0.85 |
| Reduce motion | cube opens at once (zoom 391 immediately, not busy), rotation and close are immediate |
| Overview opens while the cube is open | cube closes |
| `monitors-changed` while open | cube closes |
| Two monitors (simulated) | refuses, notification "Cube3D supports a single monitor for now." |
| Desktop Cube enabled | refuses with notification; after disabling it, the cube opens |
| Preferences: valid shortcut edit, invalid text, conflict, no conflict | stored; flagged as error and not stored; `Ctrl+Alt+Left` flagged with "switch-to-workspace-left"; free shortcut accepted |
| Packaged zip unpacked like the installer does (schemas compiled) | extension state active, shortcuts, cancel and remembered zoom work, the preferences from the package render with their descriptions |

### 18.3 Findings

1. **A plain Escape cannot cancel.** Key events for the focused Wayland client never reach `captured-event` (as with pointer events, see 15.3), and a global Escape binding would take Escape from every application. The option was removed; cancel is a configurable accelerator.
2. `gnome-extensions pack` does not include the compiled schema; the installer compiles it. Unzipping by hand needs `glib-compile-schemas`.
3. Putting the whole UI into `prefsPage.js` (no import of the extension runtime) made it testable stand-alone with a plain `gjs` script.
4. Workspace-switch gestures: not touched. GNOME's own touchpad workspace swipe would run on top of the cube; untested.

### 18.4 Status against the requirements (end of M5)

| Area | Status |
|---|---|
| Geometry and layout (FR-1 to FR-8) | Met, except face opacity and cap images (FR-8), not built |
| Rotation (FR-9 to FR-15) | Met. Rebuild on workspace count change is instant, not animated (FR-14) |
| Zoom (FR-16 to FR-19) | Met, pinch untested |
| Window interaction (FR-20 to FR-28) | Met for pointer, keyboard, popups, dialogs, minimize, edge drag; minimize animation off (FR-23); pointer resize, drag and drop, touch untested |
| Controls (FR-29 to FR-31) | Met except gestures (touchpad swipe) and hot-corner activation, not built; no animated Escape |
| Configuration (FR-32, FR-33) | Met |
| Multi-monitor (FR-34, FR-37) | Single monitor only, refuses otherwise (as decided) |
| Lifecycle (FR-38 to FR-41) | Met in the isolated session; lock, suspend and hot-plug paths are handled but only hot-plug and Overview were exercised |
| Performance (NFR-1 to NFR-4) | **Not measured.** The headless session has no GPU; 60 FPS with about 20 windows must be checked on real hardware |
| Compatibility (NFR-5 to NFR-9) | GNOME 50 Wayland only, no private binaries; translatable strings and a template exist, no translations |

### 18.5 Acceptance criteria (section 11)

1. Front face equals the flat desktop at 1:1: **met** (0 differing pixels, M1, M3).
2. Window geometry unchanged: **met** (identical before, during and after; edge drag restores the size).
3. 4 to 1 and 1 to 4 rotate by one face: **met** (two full revolutions by key, long drags, wrapping shortcuts); ten full turns in one go were not run.
4. Zoom range and combination with rotation: **met**.
5. Type, click, move, resize, maximize, minimize, close, drag and drop, print on the front face: **partly**: all but pointer resize, drag and drop and print were exercised.
6. Disable and enable ten times without leaks and without log errors: **partly**: no leaked actors in any run; the log was clean in most runs, but Clutter paint-volume criticals appeared intermittently in the headless session around Overview open and close (not reproduced on demand, not seen with Cube3D disabled) and one NaN allocation critical once.
7. 60 FPS rotation with 4 workspaces and about 20 windows on integrated graphics: **not measured**.

### 18.6 Before calling it done

- Install on the real session (`./build.sh install`, log out and in), after disabling Desktop Cube, and try it with your own windows, dash-to-panel and dash-to-dock. This is the only test that matters for performance, pinch and touchpad gestures.
- Open items with a reason to look again: intermittent Overview criticals, the NaN allocation, pointer resize on a skewed face, drag and drop across faces, printing.

## 19. Checkpoint 1 (v0.6.0) and plan for multi-monitor support (2026-11-24)

### 19.1 Checkpoint 1

State confirmed working on the real desktop by the user: cube open/close, rotation, zoom, tilt, animated workspace switching (cube flight) and wrap-around of the workspace shortcuts. Snapshot of the whole project (sources, spike harness, docs, build): `checkpoints/cp1-v0.6.0-switch-animation.tar.gz`; installable bundle `dist/cube3d@andrzej-az.github.io.shell-extension.zip`. Restore with `tar xzf` into an empty folder.

### 19.2 What GNOME does with several monitors (facts to build on)

1. **Two modes, one switch.** `org.gnome.mutter workspaces-only-on-primary` (default **true**, and the user's setting).
   - `true`: only the primary monitor has workspaces. Mutter treats windows on other monitors as "on all workspaces" (`is_on_all_workspaces()` is true), so they never change when the workspace changes.
   - `false`: workspaces span all monitors; every monitor switches together, each showing its part of the workspace.
2. **Stage coordinates are global**, in logical pixels; monitors have different sizes, positions, scales and refresh rates. `window_group` and the wallpaper group cover the whole stage.
3. **Chrome is per monitor**: stock panel on the primary only; dash-to-panel and docks may have one panel per monitor. Wallpaper is one `BackgroundActor` per monitor.
4. **One projection for the whole stage.** The Clutter perspective is centred on the stage, not on a monitor. A cube drawn on an off-centre monitor would be seen from the side (skewed). Fix (to be verified in the spike): a pre-transform shear on that monitor's cube root, `x' = x - (Mx - Cx) * z / d` (Mx = monitor centre, Cx = stage centre, d = camera distance), which moves the vanishing point to the monitor centre; it is affine, so `set_transform` can carry it.
5. A window can straddle two monitors; `get_monitor()` returns the one with the largest overlap.

### 19.3 Design

Two modes, chosen automatically from mutter's setting (no new user setting at first):

- **Mode P (primary only, `workspaces-only-on-primary = true`).** The cube covers the primary monitor only. Windows whose monitor is not the primary are not adopted: they stay in `window_group`, flat and live, exactly as GNOME shows them (sticky rule, same as FR-6). Secondary wallpaper and chrome are untouched. Cube geometry and everything else stay as they are, with `primaryMonitor` as the cube monitor.
- **Mode S (spanning, `false`).** One cube per monitor, all with the same yaw, pitch and zoom factor (zoom as a fraction of each cube's own range, so different resolutions stay in step). Each cube has the faces of every workspace showing that monitor's slice: its own wallpaper clone, the chrome clones whose position lies on that monitor, and the windows whose centre is on it; a window straddling a border gets a clipped clone on the other monitor's face. Each face container clips to its monitor rectangle. The cube root gets the shear of 19.2 (4). Input: pick uses 3D ray tests, so it works unchanged; the drag, scroll and pinch handlers act on the whole scene, and the drag factor uses the monitor under the pointer.
- **Rejected: one big cube across all monitors** (Compiz "one cube" mode). Faces would be as wide as all monitors together, windows would cross the cube's edge, and the aspect and the 1:1 near limit break with mixed resolutions.
- **Hot-plug.** Keep FR-40: the cube closes without animation on `monitors-changed`; the geometry is recomputed on the next open. The `_blocker` multi-monitor refusal is removed.

### 19.4 Milestones

| | Content | Done when |
|---|---|---|
| **M6-0 spike** (2 virtual monitors, `--virtual-monitor` twice, different sizes) | (a) shear: a rotated cube on the secondary monitor has the same perspective as on the primary (screenshot comparison); (b) clipped clone of a straddling window; (c) pick and `transform_stage_point` on the sheared root; (d) dash-to-panel with a panel per monitor | go/no-go for mode S in `REQUIREMENTS.md` |
| **M6-1 mode P** | refactor geometry from `primaryMonitor` to a monitor argument; adopt only primary-monitor windows; windows moving between monitors while open (adopt/forget on `notify::monitor`); remove the blocker for mode P | two monitors, cube on the primary, secondary windows flat and live, drag a window across |
| **M6-2 mode S** | scene holds a list of per-monitor cubes behind one yaw/zoom/pitch; per-monitor wallpaper and chrome clones; straddling windows; per-monitor geometry | both monitors turn together, 0 px difference at 1:1 on both, windows interactive on both |
| **M6-3 hardening** | hot-plug, mixed scale, resolution change while open, switch animation on both, monitor-primary change, prefs text | regression suites M2-M5 pass on two monitors |

### 19.5 Risks

| ID | Risk | Mitigation |
|---|---|---|
| R11 | Shear does not fully correct the perspective (clip planes, pivot in z) | M6-0 (a); fall back to mode P only |
| R12 | Straddling windows look wrong at the border or cost frame time | M6-0 (b); limit: only the monitor with the larger overlap shows the real window, the other a clone |
| R13 | A window moved between monitors by the user while the cube is open ends on the wrong cube | adopt/forget on monitor change; tested in M6-1 |
| R14 | Cost: every monitor draws a full cube (more fill rate, clones) | measure on real hardware after M6-2 |
| R15 | Only one real second monitor available is the user's; headless virtual monitors do not model scale factors | M6-3 asks for a real two-monitor trial |

### 19.6 Order of work

M6-0, M6-1 (delivers the user's current setup, `workspaces-only-on-primary = true`), then M6-2 only if the spike passes, then M6-3.

## 20. M6-0 spike results: multi-monitor (2026-11-24)

**Verdict: go for both modes. The perspective problem of mode S is solved by the shear, to the pixel.** Harness: `tests/run_shell.sh` takes `M0_MONITORS="1280x800 1024x800"` (one `--virtual-monitor` each); test code `tests/m6lib.py`. Test object: an opaque, rotated (35°, moved 300 px away) face with a grid and a red marker on each monitor, compared by screenshot against a single-monitor session of the same size (the truth).

| Check | Result |
|---|---|
| (a) Two 1280x800 monitors, cube root without shear | wrong: 234 194 and 205 614 pixels differ from the single-monitor truth (the cube is seen from the side) |
| (a) Same, with the shear `x' = x - (Mx - Cx) * z / d` in a wrapper actor's `set_transform` | **0 px** difference on both monitors |
| (a) Mixed widths 1280x800 and 1024x800, with the shear | 1 px and 2 px from the truth of their own sizes |
| (b) Clipping a 3D-rotated face with `clip_to_allocation` | works: an overhanging child is cut at the face edge (max x 2212 with clip, 2543 without) |
| (c) `transform_stage_point` and `get_actor_at_pos` on the sheared root | a point at the marker gives local (103.7, 58.8), expected about (100, 60); the pick returns the marker |
| (d) dash-to-panel with two monitors | one tracked `panelBox` (affects struts) per monitor, positions identify the monitor, so chrome clones can be assigned by position |

### 20.1 Facts and consequences for M6-1 / M6-2

- **Every monitor needs the shear in mode S, including the primary:** the stage perspective is centred on the whole stage, so no monitor is centred. With one monitor the shear is zero, so a single code path covers both.
- **The camera distance `d` is the stage's** (`stage.height / (2 tan(fovy/2))`), not the monitor's. `_computeGeometry` currently uses the monitor height; in multi-monitor sessions it must use the stage height for `d` (zoom range and shear). With monitors of different height the perspective strength per monitor follows the stage, which is the same for all of them.
- **The vertical shear term** (`b`, monitors at different heights) uses the same formula; it was not tested separately because the headless harness lays virtual monitors side by side only. Checked in M6-3 with a real second monitor.
- **Not yet verified:** a real window clone straddling two monitors (the clip primitive works; the window-level case is part of M6-2), fractional scaling per monitor (R15), and cost (R14).
- Harness note: `restart.sh` deletes the run directory, so reference images are kept in `scratchpad/m6`.

**Next: M6-1 (mode P), which covers the current setup (`workspaces-only-on-primary = true`).**

## 21. M6-1 results: multi-monitor, primary-only mode (2026-11-24)

**Verdict: M6-1 passed in the headless session with two virtual monitors (1280x800 each, `workspaces-only-on-primary = true`).** Code: `cube.js`, `input.js`, `extension.js`; test `tests/test_m6p.py`.

### 21.1 What was built

- **Shear wrapper (`_host`).** The cube root now lives in a stage-sized wrapper actor whose transform carries the M6-0 shear, so the vanishing point sits on the primary monitor's centre. With one monitor the shear is the identity and no transform is set.
- **Camera distance from the stage height** (zoom range and shear).
- **Faces are clipped to the primary monitor rectangle**, so the wallpaper clone and everything else never show the other monitors' area.
- **Only windows on the primary monitor are adopted.** Windows on other monitors stay in `window_group`, flat and live. A window that moves between monitors while the cube is open is released to GNOME (`_release`) or adopted (`window-entered-monitor` / `window-left-monitor`).
- **Chrome:** only chrome whose centre lies on the primary monitor is cloned and hidden; the panels of other monitors are left alone.
- **Input:** presses and scrolls outside the primary monitor are not handled by the cube. Edge-hold window moves are disabled on an edge that borders another monitor (the pointer goes on to the neighbour).
- **Guard:** with several monitors the cube opens when GNOME's "workspaces on primary display only" is on; with workspaces on all monitors it refuses with a notification until mode S exists.

### 21.2 Measured

| Check | Result |
|---|---|
| Cube open at 1:1 on two monitors vs the flat desktop | 0 px difference on the whole stage (secondary half 0 px) |
| Secondary-monitor window (GNOME marks it on all workspaces) | stays flat and live in `window_group`; not adopted |
| Window moved primary to secondary and back while open | released (parent `window_group`), then adopted again; adopted count 2, 1, 2 |
| Zoom range with two monitors | unchanged, 460 px |
| Zoomed and rotated, screenshot | cube centred on the primary monitor, panel and wallpaper inside it, secondary monitor untouched |
| `containsPoint` primary / secondary | true / false |
| Workspaces on all monitors | refused with a notification; opens again after switching the setting back |
| Criticals in this test | 0 |
| Single-monitor regression: M3 (zoom, tilt, 1:1 equals flat, fit at max zoom) | all numbers as before, 0 px |
| Single-monitor regression: M5 (shortcuts, cancel, remembered zoom, reduce motion, guards) | as before; the check "two monitors refuses" now correctly opens (mode P) |

### 21.3 Known

- **Overview with the cube open produces Clutter paint-volume criticals** (about 270 lines per open/close). Reproduced with the unchanged checkpoint 1 build, so it is older than M6; the cube closes without animation when the Overview opens. To be investigated separately.
- Test E "Desktop Cube enabled" never really enables that extension in the harness (it is not installed there); the guard itself is unchanged.
- Untested: real second monitor, per-monitor fractional scaling, dash-to-panel panels on the secondary while the cube is open, M2 and M4 suites on two monitors.

**Next: M6-2 (spanning mode S), or a real two-monitor trial of mode P first.**

## 22. M6-2 results: multi-monitor, spanning mode (2026-11-24)

**Verdict: M6-2 passed in the headless session (two virtual monitors, with and without dash-to-panel, equal and different widths).** Code: `cube.js`, `input.js`, `impl.js`; test `tests/test_m6s.py`.

### 22.1 What was built

- **Views.** The scene now owns a list of views, one cube per monitor (`{monitor, geometry, host with shear, root, faces}`); `faces` stays a flat list of all faces. With *workspaces on all monitors* (`workspaces-only-on-primary = false`) every monitor gets a cube (mode S); otherwise only the primary monitor (mode P, M6-1). The primary monitor's root leads: every yaw change is copied to the other roots (`_syncRoots`), zoom is applied to each view scaled by its own zoom range, tilt is shared.
- **Per-view content.** Each face holds its monitor's wallpaper clone, the chrome clones whose centre lies on that monitor (dash-to-panel's panel per monitor, the stock panel on the primary), and its windows, clipped to the monitor.
- **Windows.** A window's real actor lives on the face of its workspace in the view of its monitor. A window that reaches into another monitor also gets a clone in that monitor's cube (the face clips it), so a straddling window looks continuous across the border at every zoom. Clones follow `position-changed` and `size-changed`. Moving a window to another monitor moves its real actor to the other cube.
- **Input.** Drag, scroll and click work on every cube; a click on a window of a side face of any monitor rotates all cubes and activates the window. The drag speed uses the monitor where the drag began. Edge-hold window moves use the monitor under the pointer and are off on an edge that borders another monitor.
- **The multi-monitor refusal is gone.** The cube opens with any number of monitors in either mode.

### 22.2 Measured

| Check | Result |
|---|---|
| Cube open at 1:1 vs flat desktop, two 1280x800 monitors, a window straddling the border | 0 px difference on the whole stage |
| Same with dash-to-panel (a panel on each monitor) | 0 px; each cube shows its own panel |
| Same with monitors of 1280 and 1024 width | 0 px |
| Both cubes after zoom and rotation | same yaw, translation per view, each centred on its monitor; screenshots show the seams of a straddling window continuing across the border |
| Click on a window on the right-hand face of the secondary monitor's cube (face turned to 45°) | all cubes turn to that workspace (yaw 90), the window is focused |
| Window moved across the border four times (monitor 1, 0, 1, 0) | real actor changes cube each time; the clone appears in the other cube exactly while the window reaches into it (x 1100 and 900), none at 1500 and 300 |
| Animated workspace switch (cube flight) in mode S | both cubes move away, turn and come back together |
| Criticals in all of the above | 0 |
| Mode P (M6-1 test) after the refactor | unchanged: 0 px, adopt and release as before |
| Single-monitor regression: M3 (0 px at 1:1, zoom limits, fit) | as before (one 117 px bar difference in one run was the clock changing minute; the rerun gave 0) |
| Single-monitor regression: M4 (windows, close, workspace moves, sticky, minimize) | as before |
| Single-monitor regression: M5 A to D (shortcuts, cancel, remembered zoom, reduce motion) | as before |

### 22.3 Known and untested

- With four workspaces the faces next to the front one stand exactly edge-on (90°), so a side face is only visible while turning or with more than four workspaces (clicks on it were tested with the cube held at 45°).
- Not tested on a real second monitor: per-monitor fractional scaling, monitors of different heights (the vertical shear term), different refresh rates, hot-plug while open (the cube closes on `monitors-changed`, FR-40), dragging a window by the title bar across monitors with the real pointer (the move was tested through the window API), and the cost of drawing one cube per monitor (R14).
- Sticky-window clones painted above real windows (section 17 limit) also applies per view.
- Overview with the cube open still prints paint-volume criticals (section 21.3).

**Next: M6-3 (hardening on a real two-monitor setup), or the visual-extras milestone.**

### 22.4 Confirmed on the real desktop (2026-11-24)

The user confirmed on real monitors, in both modes: primary-only mode works (secondary monitor untouched); in spanning mode both cubes turn together, each centred on its own monitor, the panels are right on each monitor, and a window straddling the border looks continuous while zooming and rotating. Open: fractional scaling, monitors of different heights, hot-plug, and frame rate (no problems reported).

**Checkpoint 2 (v0.7.0)** = multi-monitor complete: `checkpoints/cp2-v0.7.0-multi-monitor.tar.gz`.

## 23. Backdrop and full cube (2026-11-24)

**Verdict: both added and tested in the headless session (one monitor and two monitors, 4 and 5 workspaces).** Code: `cube.js` (`_buildDecor`, `_updateCaps`, `_fold`), `prefsPage.js`, schema; `tests/run_prefs2.js` tests the preferences rows.

### 23.1 Backdrop (what the cube is drawn on)

- Setting "Behind the cube" (Appearance): **Wallpaper** (default, as before), a **Colour** or an **Image**. An image covers the monitor (scaled to cover, centred). One backdrop per cube monitor; monitors without a cube are untouched. Changes apply live while the cube is open.
- Implemented as a `St.DrawingArea` below each cube root; at 1:1 the faces cover it completely (0 px difference to the flat desktop measured with a colour backdrop and caps on, two monitors).

### 23.2 Top and bottom (full cube)

- Each cap is F triangles that share the cube axis; triangle j is hung on the top (or bottom) edge of face j and folded back 90 degrees, so it lines up with the faces exactly for any workspace count (checked with 4 and 5). The fold direction is measured once on a probe actor instead of assumed.
- A cap is shown only while it faces the viewer (winding of its projected quad), so the inside of the cube is never drawn over the faces. At 1:1 nothing of the caps is visible.
- Colour and an optional image for the caps (the image is spread over the whole cap, each triangle shows its part; continuous across triangles for 4 and 5 faces). Switch "Draw top and bottom" turns them off.
- The sign of the tilt was flipped: a positive tilt now looks down on the top of the cube (drag down = pull the top towards you). Looking from below shows the bottom.
- With the camera level with the cube centre the top shows from a tilt of about 20 degrees, so the default **tilt was raised from 12 to 25 degrees** (setting "Tilt"; the saved value of anyone who changed it is kept).

### 23.3 Measured

| Check | Result |
|---|---|
| Caps at tilt 12, 20, 25, 30, 45, -30 | hidden, top, top, top, top, bottom |
| Colour backdrop, image backdrop, image on the caps, wallpaper again, caps off, all live | work, 0 criticals |
| Two monitors, spanning mode | both cubes have backdrop and caps; 1:1 equals flat desktop, 0 px |
| Five workspaces (pentagon) | cap image continuous across triangles |
| Preferences rows (mode, colour buttons, images with Choose and Clear, switch) | values reach the settings; file names with `&` shown correctly |
| M3 regression (zoom, tilt, 1:1 equals flat, fit) | as before, 0 px |

### 23.4 Known

- Faint hairlines between cap triangles show inside an image on the caps (anti-aliasing at the shared edges); plain colour has none.
- The caps are flat-coloured (no lighting, no transparency); Compiz-style translucent faces and reflection are not done.
- Dragging a cap image from a very large file uses at most 2048 px of it.

### 23.5 Keyboard tilt (2026-11-24)

User feedback: the bottom of the cube could not be seen (a drag tilts only while the button is held unless "Tilt springs back" is off) and the expected Compiz-style keys did nothing. While the cube is open, GNOME's own `switch-to-workspace-up` / `-down` shortcuts (default `Ctrl+Alt+Up` / `Ctrl+Alt+Down`; workspaces are horizontal, so they have no other use) now tilt the cube by 45 degrees per press towards the top or the bottom, clamped at ±90 (a straight look at the cap), without spring-back. With the cube closed they keep their GNOME behaviour. Tested headless on two 1920x1080 monitors: from the default 25 degrees, Up twice gives 70 and 90 (top cap), Down gives 45, 0, -45 and -90 (bottom cap).

### 23.6 Flicker when the cube opens (2026-11-24)

Reported: the active side flickers for one frame when the cube appears. Not visible in captured stills, so the likely cause was found by timing: building the caps (F triangles x 2 x monitors, each a full-size cairo texture, 16 textures on two monitors) took about 40 ms inside the frame that opens the cube on the fast headless machine (3 ms without caps), more on a laptop. Fix: the caps are now built in a low-priority idle callback after the first frames of the opening animation (they cannot be seen before the tilt reaches about 20 degrees), and a plain-colour cap is drawn at 1/8 resolution and scaled up (images at 1/2). `enter()` now takes 2 to 6 ms with caps on. Note for later: Clutter scales an actor after it rotates, so a card folded flat scales its height with `scale_z`, not `scale_y`. Not confirmed on the user's screen yet; if the flicker remains, the next suspects are the window actors being reparented into the faces and the swap between the live panel and its clones.

### 23.7 Tilt about the wrong axis, cap flash, and the multi-monitor flicker (2026-11-24)

Findings while chasing the "flicker when the cube opens" (present on two monitors with the caps, absent without the caps, absent on one monitor, absent in screen recordings, so a display-path effect; no help from disabling direct scanout):

1. **The tilt rolled the cube when another workspace was in front.** Yaw, pitch and zoom were all on the root actor, and Clutter rotates about x in the frame of the already yawed actor: at yaw 90 a "tilt" of 25 degrees turned the cube about the viewing axis (the panel ran diagonally across the screen). It looked right at workspace 1 only, where every earlier test was done. Fixed by a separate `tilt` actor between the shear host and the yaw root (`host > tilt > root`); `test_tilt_axis.py` checks that the front face's top edge stays horizontal at yaw 0, 90, 180 and 270.
2. **The caps were painted once at full opacity before they were hidden.** Measured with a repaint log: the first five cap repaints came 7 to 10 ms after the cube opened with opacity 255, while the viewer is inside the cube at zoom 0, so the caps' underside (a ceiling and a floor wedge) was drawn for a frame. Now the cap triangles are created invisible and shown only while the camera is outside on their side. The decision no longer reads actors (a hidden actor has no allocation): the camera height in the cube's frame is `L * sin(tilt)` with `L = D + apothem + zoom`, and the top cap shows when it is above minus half the monitor height (bottom: below plus half). This matched the old winding test in 486 of 486 combinations of yaw, zoom and tilt, on one and on two monitors.
3. Smaller: the opening animation starts after the first flat frame has been painted (the first animated frame used to jump from zoom 0 to 98 on the NVIDIA setup); the caps are built lazily and at low resolution; the whole cube now fits with room for the resting tilt (fit factor 0.85 to 0.78).

Debug aids kept as hidden settings: `debug-open-trace` (journal line with the frames of the opening animation) and `debug-no-unredirect`.

Follow-up (user: "glitch becomes less aggressive" after 23.7): the remaining effect is likely the first paint of a cap texture at the moment it becomes visible. Hidden caps now sit at opacity 1 (painted, so their textures exist, but invisible) instead of being unmapped, and they fade in over 160 ms when the camera passes the cap plane (60 ms out). Headless: the repaints in the first 250 ms of opening all happen at opacity 1; the top cap reaches 255 at 25 degrees tilt and the bottom cap at -35.

Follow-up 2 (user: the flicker comes rarely, at the first frame or in the middle of the opening animation; unchanged by disabling compiz-windows-effect, magic-lamp and burn-my-windows, whose only effect was the paint-volume criticals in the journal): the caps are no longer created or painted while the cube is opening. They are built when the opening animation has finished and then fade in (the top cap in about 160 ms). Headless, two monitors: no cap exists for the first 500 ms, the first cap repaint is at 510 ms, the top cap is at full opacity 200 ms later, no errors. The working theory behind this is the hybrid Intel + NVIDIA display path (a copy of the frame for the monitor on the other GPU, driven by the damaged region, which large tilted surfaces make unreliable); it is not proven.

### 23.8 Confirmed (2026-11-24)

The user confirmed on the real two-monitor setup that the flicker is gone with the caps built after the opening animation. Tilt about the screen's x axis, the caps and the backdrop are part of v0.8.0.

**Checkpoint 3 (v0.8.0)** = backdrop, full cube, keyboard tilt and the flicker fixes: `checkpoints/cp3-v0.8.0-full-cube.tar.gz`.

### 23.9 Top and bottom show the wallpaper (2026-11-24)

Request: draw the top and bottom with the current wallpaper. New setting "Top and bottom show" (`cap-mode`): **Wallpaper** (now the default), Colour or Image. The wallpaper is read when the caps are built (every time the cube opens): `picture-uri-dark` when GNOME is dark, else `picture-uri`; a dynamic-wallpaper XML contributes its first file; the picture is spread over the whole cap (cover, centred, each triangle shows its own part). If the file is missing or unreadable the caps fall back to the colour. Tested headless: a test wallpaper appears on the caps and faces, an unreadable path falls back to the colour (8 caps built), no errors. Limit: the faces show the real, GNOME-scaled wallpaper, the caps a plain cover-fit of the picture file, so the two can differ in cropping.

### 23.10 Caps present from the start of the opening (2026-11-24)

Request: the top and bottom should appear with the opening, not after it. Done without bringing the flicker back (the flicker needs the caps to be created and painted for the first time while something moves): the caps are created when the cube opens, painted invisibly (opacity 1) for two frames while the view is still flat, and only then does the animation start; each cap fades in the moment the camera passes its plane. To make that moment come early: the resting tilt is applied at once and takes effect through the zoom (tilt factor ramps over the first 15 percent of the zoom range instead of 30), so the top shows about 100 ms into the 500 ms animation (headless, two monitors; it used to be the end). Decoded pictures (wallpaper, cap and backdrop images) are cached between openings and decoded ahead of the first one (the first opening took 211 ms to decode a wallpaper, later ones 11 ms). The price: the cube starts to move 100 to 150 ms after the shortcut in headless, while the caps are created and warmed; on faster frames it is less. M3 regression unchanged (0 px at 1:1).

### 23.11 Modifier plus left drag rotates the cube (2026-11-24)

Request: a hotkey that, held together with the left mouse button, rotates the cube. Setting "Rotate with the mouse while holding" (`drag-modifier`, default `Ctrl+Alt`; presets Ctrl+Alt, Ctrl+Shift, Alt+Shift, Alt, Ctrl, Super, or off). While the cube is open and the keys are held (polled every 40 ms with `global.get_pointer()`), a transparent shield actor covers the stage, because a click on a Wayland window never reaches the stage's event handler; the press lands on the shield and starts the same drag as on empty space (horizontal turns with inertia and snap, vertical tilts). The shield disappears when the keys are released. Tested headless: a plain click on a window reaches the application (press and release logged); with Ctrl+Alt held, a 320 px drag over the same window turns the cube (yaw 45 while held, 90 after the snap) and the application receives no press or release (only the modifier key events and pointer enter and leave); no errors. Limit: only while the cube is open (from the plain desktop the shortcut `Super+C` comes first).

Follow-up (user: do it): the same gesture from the plain desktop. With the drag keys held for two polls (about 100 ms) and the cube closed, a transparent gate covers the screen (not when Overview, the lock screen or Desktop Cube blocks the cube); the left press on it opens the cube (animated) and, once the opening has finished and the button is still down, the held button continues as a rotation drag from the pointer's position (`continueDragFromPointer`). Tested headless: gate shown, cube opened by the press, 320 px drag turned it (yaw 135 while held, 180 after the snap), the application received no press or release, no errors. Cost: one 50 ms poll of the modifier state while the extension is enabled. Side effect: while the keys are held with the cube closed the pointer is over the gate, so a window under it sees a pointer leave until the keys are released.

Follow-up 2 (user: can the cube be as close to the screen as possible in this mode): yes. The closed-cube gesture no longer zooms out. It opens the cube instantly at zoom 0 and no tilt (the nearest the cube can be to the screen: the front face exactly at 1:1), the held button drags straight away, and when the button is released the cube snaps to the nearest face and closes again (`transient` open: the zoom is not remembered, `saved-zoom` stays as it was). Tested headless: open at the press with zoom 0, 240 px drag turned it to 34 degrees at zoom 0, closed after release, `saved-zoom` unchanged, no press or release reached the application, no errors. To rotate a zoomed-out cube use `Super+C` first, then the same keys and drag.

Follow-up 3 (user: allow dragging up and down too in this mode): in the close-up gesture a vertical drag now tilts the cube at 1:1 as well (the fade of the tilt towards 1:1 is switched off for this quick look, and the real panel is shown live only while the tilt is also zero). Dragging down looks at the top (top cap shown), dragging up at the bottom; on release the tilt returns to zero (not to the resting tilt) and the cube closes. Tested headless, a 320 px drag each way: tilt 36 and -36 degrees at zoom 0, the matching cap fades in, the panel is restored after release, no errors.

## 24. Plan: a separate cube per monitor (2026-11-24)

**Status: plan only, nothing built.** Request: with two monitors, turn the two cubes independently (each monitor's cube to its own face) instead of together.

### 24.1 The constraint everything hangs on

GNOME (Mutter) has **one active workspace for all monitors** (mode "workspaces on all monitors"); the other mode ("workspaces on primary only") makes the secondary monitor independent of workspaces altogether. There is no per-monitor workspace in the shell. So independent cubes can exist **only while the cube is open**, as a view-level state; when the cube closes, every monitor shows the one active workspace again. Making per-monitor workspaces permanent would mean emulating them (hiding and showing windows per monitor outside the cube), which is a different and much larger project and is not part of this plan.

### 24.2 Research (headless, two 1280x800 monitors, workspaces on all monitors, windows on workspaces 1 to 3)

| Question | Result |
|---|---|
| Can a window of an inactive workspace be focused without switching workspace? | **No.** `focus()` leaves focus and workspace unchanged. (A plain `activate()` from the extension did not switch either; the cube's own way, turning to the face so that the workspace is activated and then activating the window, works and is what is used today.) |
| Does a window of an inactive workspace, shown on a cube face that is in front on one monitor while another workspace is active, get **pointer** input? | **Yes**, when the face and the window are pickable: enter, motion, press and release arrived with correct surface coordinates (300, 200 for a click at the projected centre), the active workspace and the keyboard focus did not change. |
| Does it get **keyboard** input? | **No**: after the click the focus was still the old window and typed keys were not delivered. |
| Do two cubes already show different content per monitor? | Yes: each cube shows the windows of its own monitor (a window reaching into the other monitor gets a clipped clone there), so a cube turned to another face shows that face's windows of that monitor. |
| Where is the rotation state? | Shared: one `yaw`, `_nearest`, `_target`, token and pending-exit flag in the scene; the second cube only copies the first one's angle (`_syncRoots`). Uses of that state: `_nearest` 12, `_target` 6, `yaw` 17, `currentFace` 9, `rotate*` 14, `_updatePickable` 4, `_updateChromeLive` 6, `_sortFaces` 4, `_syncWorkspace` 2 (in `cube.js`, `input.js`, `impl.js`, about 1700 lines in all). |

Consequence for the design: pointer input on a non-active front face is possible, keyboard input is not. That is the same situation as the side faces today, and the existing answer applies: windows of a front face whose workspace is not the active one are hidden from picking, a press on them is found by our own hit test, it **activates that workspace and the window** and is not passed on to the application.

### 24.3 Design

**Model.** Each view gets its own `{yaw, nearest, target, token, tween}`. One view is the **focus view**: the cube whose front face is the active workspace and which keyboard shortcuts act on. Zoom and tilt stay shared (both cubes the same size and attitude), which keeps every zoom, tilt and cap rule as it is.

**Who is the focus view.** The view of the monitor that last received a deliberate action: a click or drag on it, a shortcut pressed while the pointer was over it, or the monitor of the focused window after a window is activated. Initially the primary monitor.

**Rules.**
1. A drag, a click on a face, or the mouse-modifier drag on a monitor turns that monitor's cube only and makes it the focus view; the real workspace follows its front face (as today).
2. Workspace shortcuts, `Ctrl+Alt+Left/Right`, turn the focus view; the other cubes stay. The real workspace follows the focus view.
3. A press on a window of a non-focus view's front face: that view becomes the focus view, the workspace is activated, the window is activated (first click not forwarded, as for side faces today). After that the window is live like any front window.
4. The other cube's front windows stay *visible and live-looking* but are hidden from picking until that view is the focus view; their own wallpaper, panel clones and caps follow the view's own pitch-independent logic (the facing test uses shared tilt and zoom, so it does not change).
5. Wheel zoom, the tilt keys and the pitch drag stay shared. A horizontal drag is per monitor.
6. Closing the cube (any way) turns every view to the active workspace's face (the exit animation already does this for one view; here per view, in parallel). The independent state is not remembered.
7. A window dragged between monitors keeps its workspace; on the other monitor's cube it shows only if that cube is turned to the window's workspace.
8. Switch animation (cube flight on a normal workspace switch) is unchanged: from the closed state both cubes start from the same face.
9. A setting "Cubes turn: together / independently" (`cube-mode`, default together). With one monitor, or workspaces on the primary monitor only, the setting has no effect.

**Code plan.**
- `View` object grows `yaw`, `nearest`, `target`, `token`, `exitAfter`; the scene keeps `focusView` and shared `zoom`, `pitch`.
- Replace `this.yaw`, `this._nearest`, `this._target` by per-view access (`view.yaw` etc.); keep `scene.yaw` as the focus view's, so input, tests and `playSwitch` keep working.
- `_syncRoots` becomes a mode switch: together = copy the focus view's angle, independent = nothing.
- `rotateToFaceNumber`, `flingTo`, `stopAnimation`, `_onYaw`, `_updatePickable`, `_updateChromeLive`, `_sortFaces`, `_syncWorkspace` take a view (default: the focus view).
- `input.js`: the drag starts on the view under the pointer (`monitorAt`) and sets the focus view; the press on a non-focus front window is handled by the existing `_windowAt` path with the view's own front face.
- `impl.js`: workspace shortcuts and the cancel shortcut act on the focus view (the one under the pointer when the shortcut is pressed).
- Preferences: one combo row. Schema: one key.

### 24.4 Milestones

| | Content | Done when |
|---|---|---|
| **M7-0 spike** | per-view yaw with the shared code paths switched off for one view; check pick hiding per view, the real workspace follow, exit of two different faces | two cubes on two different faces, a click on the second cube's window activates it and its workspace, the closing animation brings both home, no criticals |
| **M7-1 state per view** | the refactor above behind the setting, default together, with the whole existing suite unchanged (M3 to M6, 0 px at 1:1 on both monitors) | together mode is byte-for-byte the same behaviour; the independent mode turns one cube by drag and by shortcut |
| **M7-2 focus and input** | focus view rules, hit testing, shortcuts, the mouse-modifier gesture and the close-up gesture per monitor | rules 1 to 5 tested with the virtual pointer and keyboard |
| **M7-3 hardening** | exit, workspace count change while independent, hot-plug, window moves between monitors, sticky windows, caps, preferences row, documentation | regression on one and two monitors; real two-monitor trial |

### 24.5 Risks

| ID | Risk | Mitigation |
|---|---|---|
| R16 | "Which workspace is active" surprises the user when two cubes show different faces (typing goes to the focus view's workspace only) | the focus view is marked (for example a slightly brighter panel or a thin outline), and a click always makes a view the focus view |
| R17 | Closing snaps the non-focus monitor to a workspace it was not looking at | animate it, and say so in the documentation; optional later: remember the faces for the next opening |
| R18 | The refactor breaks the shared mode | M7-1 keeps the whole suite as the gate, and the new state is behind a setting whose default is the old behaviour |
| R19 | Shortcuts and the modifier drag need a monitor to act on, and the pointer may be on a monitor without a cube (primary-only mode) | fall back to the primary view; the independent mode exists in spanning mode only |
| R20 | Workspace shortcuts at the OS level (Super+number, the panel) have no monitor | they act on the focus view |

### 24.6 Effort and an easier first step

M7-1 and M7-2 are the bulk: they touch about 60 places that read or write the shared rotation state, plus the tests. M7-0 is small and decides whether the pointer and focus rules feel right before the refactor.

A cheaper stepping stone that needs the same per-view yaw: an **offset mode** in which the second monitor's cube always shows the face next to the first monitor's (a panorama, the two cubes turning together with a fixed difference of one face). It needs only the per-view angle plus a constant, no focus model, and it is the first half of M7-1.

### 24.7 Decisions needed before building

1. Is it acceptable that the independent state exists only while the cube is open, and that closing brings every monitor back to the active workspace?
2. Should wheel zoom and tilt stay shared between the cubes (recommended), or also be per monitor?
3. Start with the offset mode (small, useful at once), or go straight to the independent mode?


### 24.8 Offset mode ("panorama") built (2026-11-24)

First step of the plan, as recommended: setting `cube-mode` (`together` default, `panorama`) with workspaces on all monitors. Each view has an integer `offset` (its place in the row of monitors by x, relative to the primary monitor) and its yaw is the leading cube's yaw plus `offset * unfold(zoom) * theta`, where `unfold` is a smoothstep of the zoom over the first 30 percent of the range: at 1:1 every cube shows the active workspace (0 px against the flat desktop on two monitors), zoomed out the second monitor shows the next face. Per view: face sorting, the front face, live-window picking and the panel clones now use the view's own yaw; a window is live only if its face is in front in its own cube **and** its workspace is the active one, any other front window is second-class (hidden from picking, found by the hit test: a click scrolls the leading cube to that workspace and activates the window, the first click is not passed on). Tested headless (two monitors): 0 px at 1:1, zoomed out the fronts are 0 and 1 (root angles 0 and -90), a click on the monitor 2 window of workspace 1 scrolls to yaw 90 (fronts 1 and 2), activates workspace 1 and focuses the window, closing leaves workspace 1 active; together mode, primary-only mode, the single-monitor regressions (M3, mouse modifier, close-up gesture, tilt axis) unchanged, no criticals.

Found on the way: the cube root was reactive and stage-sized, so the primary cube's root covered the left part of the second monitor's cube (picks there went to the wrong cube; found because the face of the second cube was only picked beyond x of about 2000). The roots are now not reactive; empty space is caught by a flat actor per monitor (`catcher`, limited to its monitor) and drags grab on it (a grab only delivers to a reactive actor).

Still planned (24.4): the independent mode (a focus view and one rotation per cube); the per-view state introduced here (`offset`, per-view yaw and front) is its first half.


### 24.9 Independent mode built (2026-11-24)

The plan of 24.3 in a small form: `cube-mode = independent` (workspaces on all monitors). The scene's leader (`this._root`, which `yaw`, `currentFace`, `rotate*`, `_nearest`, `_target` and the workspace sync all use) is now the **focus cube** and can be switched: `focusView(view)` re-points the leader, takes the new cube's nearest face, activates its workspace and re-sorts. The cube that was turning keeps its animation (its callback is dropped, the angle keeps tweening) and reports through its own `notify::rotation-angle-y` (`_onViewYaw`: re-sort, front, picking). Other cubes keep their own angle (`_syncRoots` copies only in together and panorama mode, at opening, after a rebuild and during a workspace-switch flight). A face is **live** if it is in front in its own cube and on the active workspace (`isLiveFace`); a press on a window of any other front face is found by the hit test, makes that cube the focus cube, turns it to that face and activates the window (first click not forwarded). The cube under the pointer takes a drag (`_beginDrag`), and the workspace shortcuts and move-window shortcuts act on the cube under the pointer. Closing turns every cube to the active workspace's face by the shortest way (virtual duplicate faces included), in parallel with the zoom-out.

Tested headless, two monitors: opening both on workspace 0; a drag on monitor 2 turns only that cube (yaws 0 and 90), makes it the focus cube and activates workspace 1; `Ctrl+Alt+Right` with the pointer on monitor 1 turns only that cube; with cube 2 on workspace 1 and the active workspace 1, a click on the workspace-0 window on cube 1 makes cube 1 the focus cube, activates workspace 0 and the window, cube 2 stays on workspace 1; closing brings both home; no criticals. Panorama, together, primary-only (two monitors) and the single-monitor suites (M3, mouse modifier, close-up gesture, tilt axis) unchanged.

Known (from the plan, unchanged): the independent state exists only while the cube is open; windows on a face that is not the active workspace cannot be typed into until it is activated; no visual mark yet for the focus cube; wheel zoom and tilt are shared; not tried on the real monitors.

## 25. Plan: separate workspaces per monitor (2026-11-24)

**Status: plan and research only, nothing built.** Request: a separate set of workspaces for each monitor (for example one monitor has 1, 3, 5, 7 and the other 2, 4, 6, 8), so that a cube per monitor has its own faces. Without it, section 24's independent cubes only show different workspaces temporarily and everything snaps back to one workspace when the cube closes.

### 25.1 The idea and why it works

GNOME has one active workspace for all monitors, and Mutter hides every window that is not on it. Section 24's research showed that a window of an inactive workspace cannot be focused or typed into. The way out is the stick state: **a sticky window ("on all workspaces") is visible and fully usable whatever workspace is active.** So per-monitor workspaces can be done with the real Mutter workspaces and plain stick and unstick, with no compositing tricks:

- The real workspaces are divided among the monitors (by index: with M monitors, monitor k owns workspaces with index mod M = k, so 1, 3, 5, 7 and 2, 4, 6, 8 for two monitors).
- Each monitor has a **current workspace** `c_k` (one of the ones it owns). One monitor is the **focus monitor** `f`; Mutter's active workspace is always `c_f`.
- A window sits on a monitor and has an intended workspace (one that monitor owns). It is shown when that workspace is the monitor's current one. For the focus monitor that happens by itself (active workspace). For every other monitor the windows on its current workspace are **stuck** and all its other windows are unstuck and kept on their own workspace (hidden by Mutter).
- Switching a non-focus monitor's workspace = unstick the old current windows, put them back on their workspace, stick the windows of the new one. Making a monitor the focus monitor = stick the old focus monitor's current windows, activate the new monitor's current workspace, unstick that monitor's current windows.

Everything else (keyboard focus, input, Alt+Tab, the dash, applications) stays the shell's own.

### 25.2 Research (headless, two monitors, workspaces on all monitors, four workspaces)

| Question | Result |
|---|---|
| Does `stick()` show a window of an inactive workspace at once? | **Yes**: WinB (workspace 1, active 0) went from not visible to visible, `is_on_all_workspaces` true. |
| Can it be focused and typed into? | **Yes**: `focus()` focused it and typed keys reached the application, the active workspace stayed 0. |
| Does it stay visible when the active workspace changes? | **Yes** (active 2: still visible; its reported workspace follows the active one). |
| What does `unstick()` do? | It puts the window on the **currently active** workspace (WinB landed on workspace 2), not on its old one. The extension must remember each window's intended workspace and restore it with `change_workspace_by_index`. |
| After restoring, does it hide again? | **Yes**: on workspace 1 with workspace 2 active it is hidden. |

Rejected alternative: partitioning the workspaces without sticking and showing the other monitor's windows only through the cube. Windows of inactive workspaces cannot take keyboard focus (section 24.2), so the second monitor would be display-only. Also rejected: a permanent always-on cube as the compositor for the monitors (far larger, and every shell feature would have to be re-implemented).

### 25.3 Design

**Ownership.** `owned(k)`: workspace indices with `index mod M = k` (monitors ordered primary first, then by x). Needs a fixed number of workspaces, a multiple of M (dynamic workspaces make the last empty workspace belong to one monitor only). A setting "Workspaces per monitor" (default 4 for two monitors) sets the workspace count to that times M (and turns dynamic workspaces off, after asking), or the extension just asks the user to set a fixed count and warns if the count does not fit.

**State.** `currentWs[k]`, `focusMonitor`, and for each managed window `{monitor, ws}` (the intended workspace). Windows that are stuck by the user (always on all workspaces) are left alone.

**Events to follow.**
1. New window: it belongs to the monitor it opens on and gets that monitor's current workspace.
2. Window moved to another monitor (`window-entered-monitor`): it takes the new monitor's current workspace and the stick state of that monitor.
3. Workspace changed from outside (move-window shortcuts, the Overview, the workspace shortcuts, Super+number, a click in the Overview): treat as "make the owner of that workspace the focus monitor and set its current workspace".
4. Focus window changes: the focused window's monitor becomes the focus monitor.
5. Monitors changed, workspaces added or removed, session lock: recompute ownership, put every window back on a workspace its monitor owns (the primary's current one for a vanished monitor), unstick everything we stuck.
6. Disable: unstick everything and restore the intended workspaces, so nothing stays stuck.

**Shortcuts.** The workspace shortcuts (Ctrl+Alt+Left/Right) switch the **monitor under the pointer** within its own owned workspaces (wrapping); Super+number and the move-window shortcuts follow the same rule. The animation on a monitor switch is the cube flight on that monitor only (a per-monitor flight).

**Cube.** The faces of a monitor's cube are its owned workspaces. That requires the cube's geometry to be per view instead of shared (`F`, `N`, `theta`, the workspace of each face): about 60 places read the shared values today. Turning a cube to a face sets that monitor's current workspace (and makes it the focus monitor); the independent mode of section 24 (one rotation per cube, a focus cube) is the base and needs nothing new for the faces; closing the cube leaves every monitor on its own current workspace (no snapping to one workspace any more). Windows are placed on the face of their intended workspace in the view of their monitor, as now.

**Without the cube.** The whole feature works with the cube closed (it is the workspace logic itself); the cube only shows it.

**Preferences.** "Separate workspaces for each monitor" (off by default), "Workspaces per monitor". Only effective with workspaces on all monitors.

### 25.4 Milestones

| | Content | Done when |
|---|---|---|
| **M8-0 spike** | the manager without the cube: ownership, current workspaces, focus monitor, stick and restore, the shortcuts per monitor, event handling (items 1 to 6) on two virtual monitors with the test windows | two monitors with 4 and 4 workspaces, windows appear and disappear per monitor, typing works on both, no stuck windows after disable, no flicker in captured frames |
| **M8-1 per-view geometry** | `F`, `N`, `theta`, the face-to-workspace map per view; the existing suites on one monitor unchanged | together, panorama and independent modes work as before when every monitor owns all workspaces |
| **M8-2 cube and sets** | faces of a cube = owned workspaces; rotation sets the monitor's workspace; closing keeps the current workspaces; move-window shortcuts and the edge drag within the owned set | the cube per monitor shows its own workspaces, interactions as in section 24 |
| **M8-3 hardening** | hot-plug, Overview, lock screen, fullscreen windows, dynamic workspaces, preferences, documentation | regression plus a real two-monitor trial |

### 25.5 Risks

| ID | Risk | Mitigation |
|---|---|---|
| R21 | A one-frame flicker when windows are stuck or unstuck, or when the focus monitor changes | stick the windows that must stay visible first, switch, then unstick; capture frames in M8-0 |
| R22 | GNOME features that list windows (Alt+Tab, the dash, the Overview) show windows of hidden workspaces; the workspace indicator shows all workspaces | acceptable at first; a focus request for a hidden window switches that monitor's workspace (item 3) |
| R23 | An application asks for the focus on a hidden window (notification click) | Mutter activates that window's workspace; the signal handler maps it to its monitor and sets the current workspace |
| R24 | The state is lost if the shell restarts (the intended workspaces are the windows' real workspaces, so little is lost; stuck windows are not) | on enable, derive everything from the real workspaces and drop all stick states we may have left |
| R25 | User sticky windows and windows spanning two monitors | leave user-sticky windows alone; a window belongs to the monitor of its largest overlap, as now |
| R26 | The partition by index confuses the numbers shown by GNOME (workspace 3 for monitor 1's second workspace) | document it; an optional offset display is future work |
| R27 | Effort: the per-view geometry refactor is the bulk | M8-0 first (no cube), M8-1 as a refactor with the old suite as the gate |

### 25.6 Decisions needed before building

1. Is the partition by index (monitor 1: 1, 3, 5, 7; monitor 2: 2, 4, 6, 8) fine, with the same number of workspaces per monitor?
2. May the extension ask to turn dynamic workspaces off and fix the count (a multiple of the number of monitors)?
3. Should the feature also work with the cube closed (recommended), with the cube only showing it?


## 26. M8-0 results: separate workspaces per monitor, without the cube (2026-11-24)

**Verdict: M8-0 passed in the headless session (two 1280x800 monitors, workspaces on all monitors, three test windows).** Code: `sets.js` (new, `WorkspaceSets`), `impl.js` (wiring, shortcuts, no slide animation), preferences and schema (`separate-workspaces`, `workspaces-per-monitor`, `prev-dynamic`, `prev-num`); test `tests/test_sets.py`. The cube itself is not involved yet (M8-1 and M8-2).

### 26.1 What was built

- **Ownership and state** exactly as in 25.3: monitors in the order primary, then by x; monitor k owns workspaces with index mod M = k; per monitor a current workspace; a focus monitor (Mutter's active workspace is its current one); per managed window (normal, not transient, not user-sticky) the workspace it should be on.
- **The three-phase update** (`apply`): stick the windows that must stay visible on an inactive workspace, activate the focus monitor's workspace, then unstick everything else and put it back on its own workspace (unstick lands on the active workspace, so the intended one is restored by hand).
- **Events followed:** new windows (they take the current workspace of their monitor), a window entering another monitor (it takes that monitor's current workspace), a workspace activated from outside (shortcuts, Overview, `Alt+Tab`: the owner monitor becomes the focus monitor with that workspace as its current one), a focus change (the focused window's monitor becomes the focus monitor), monitors changed and workspace count changed (restart).
- **Shortcuts:** with the cube closed, `Ctrl+Alt+Left/Right` switch the monitor under the pointer inside its own workspaces (wrapping), and the move-window shortcuts move a window along its monitor's own workspaces. GNOME's slide animation is skipped while the feature is on.
- **Fixed workspace count:** switching the feature on sets dynamic workspaces off and the number of workspaces to workspaces-per-monitor times the number of monitors, remembers the old values and tells the user; switching it off restores them and keeps what is on screen visible.
- **Safety:** a loop breaker (more than 40 updates in a second stops the manager), echoes of our own changes are ignored for 250 ms, switching off or disabling the extension unsticks everything.

### 26.2 Measured

| Step | Result |
|---|---|
| Enable | 8 workspaces, ownership [0,2,4,6] and [1,3,5,7], current [0,1], focus on the primary monitor |
| WinB and WinC moved to monitor 2 | both take workspace 1 and are sticky (visible) |
| WinC moved to the next workspace of monitor 2 | workspace 3, not visible |
| `Ctrl+Alt+Right`, pointer on monitor 2 | current [0,3], active workspace 3: WinA (monitor 1, workspace 0) **stays visible**, WinB hidden, WinC visible |
| Typing | keys reached WinA (monitor 1) and WinC (monitor 2) |
| `Ctrl+Alt+Right`, pointer on monitor 1 | current [2,3], WinA hidden, WinC (monitor 2) still visible |
| Feature off | nothing sticky, dynamic workspaces restored, no criticals |

Found and fixed on the way: the shell stopped answering for a while after a window was moved because the handlers of our own changes chased each other (a loop); the echo filter and the loop breaker are the answer, and a filter must not swallow real events (window entering a monitor is not an echo). Also: `stop()` now keeps the windows that were on screen on screen.

### 26.3 Not done yet

The cube does not know about the workspace sets: with the feature on, the cube still uses all workspaces on every monitor (M8-1: per-view geometry, M8-2: faces = owned workspaces). Flicker when windows are stuck or unstuck was not checked on the real display; hot-plug, Overview and fullscreen windows are M8-3.


## 27. M8-1/M8-2 results: the cube with separate workspaces (2026-11-24)

**Verdict: passed in the headless session (two 1280x800 monitors, four workspaces per monitor).** Code: `cube.js` (sets mode), `sets.js` (`workspaceOf`, refocus), `impl.js`. Test: `tests/test_sets_cube.py`.

### 27.1 What was built

- **No per-view geometry was needed.** The plan (25.3) expected the face count and angle to become per monitor; with the same number of workspaces per monitor (the extension fixes the count to a multiple of the number of monitors) `F`, `N` and `theta` are the same for every cube, so only the **face-to-workspace map** is per view: each view has `wsList` (the real workspaces of its monitor) and face j shows `wsList[j % N]` (`_wsOfFace`, `_faceIndexOfWs`). Uneven counts per monitor would need real per-view geometry; they cannot occur with the count the extension sets.
- Sets mode implies independent cubes (one rotation per cube, the focus cube is the focus monitor's). Each cube starts on its monitor's current workspace; turning a cube makes its nearest face that monitor's current workspace (`sets.setCurrent`), which activates the workspace for the focus monitor and sticks or unsticks the windows of the others; a workspace switched from outside turns the owner monitor's cube; windows are placed by the workspace the manager wants them on (`workspaceOf`), not by Mutter's sticky state; live faces are the fronts on the monitor's current workspace on every monitor (their windows are stuck and usable).
- Closing keeps every cube's own nearest face as its monitor's current workspace; cancel (`Ctrl+Super+Escape`) restores the workspaces of the moment the cube opened; the move-window shortcuts move along the monitor's workspaces and turn the cube; a workspace-count change closes the cube (the manager restarts).
- The manager keeps the user's focus window when it activates a workspace (Mutter would pick another one).

### 27.2 Measured

| Step | Result |
|---|---|
| Open with sets | two cubes, faces of monitor 1: workspaces 0, 2, 4, 6; monitor 2: 1, 3, 5, 7, each on its current workspace |
| Drag on cube 2 | its yaw 0 to 90, monitor 2's current workspace 1 to 3, active workspace 3, focus monitor 2, cube 1 unchanged |
| `Ctrl+Alt+Right`, pointer on monitor 1 | only cube 1 turns, current [2, 3], focus monitor 1 |
| Close | each monitor keeps its workspace; the windows of both current workspaces are visible, the others hidden |
| Cancel after turning cube 2 two faces | back to current [0, 1] |
| Click on a window of the other cube (its current workspace) | reaches the application; focus moves to that window |
| All earlier suites (independent, panorama, together, primary-only, M3, mouse modifier, tilt axis, sets without the cube) | unchanged, no criticals |

### 27.3 Still open

Flicker on the real display when windows switch state; hot-plug, the Overview, fullscreen windows, dragging a window between monitors while the cube is open and the edge drag across a monitor's workspaces (M8-3); a visual mark for the focus cube; the closed-state cube flight per monitor (the slide is skipped with sets).


## 28. The cube on one monitor only (2026-11-24)

User request: with two monitors the cube showed on both; it should be possible to show it on one only. Setting `cube-monitors` (`all` default, `primary`, `pointer`): the views (cubes) are created for the chosen monitors only (`_pickViewMonitors`, lead monitor first); with `pointer` the monitor under the pointer when the cube opens is chosen (the gesture and `Super+C` both). Everything that used the primary monitor as the cube's monitor uses the lead monitor now (geometry, shear, chrome clones, rebuild). Windows of a monitor without a cube are not adopted: they stay in the window group, flat and live (clicks reach them), which also holds with separate workspaces per monitor (their stick states belong to the manager); a window that enters a monitor with a cube is adopted, one that enters a monitor without a cube is released. Tested headless on two monitors: `primary` with the pointer on monitor 2 gives one view for monitor 1 and 0 px difference at 1:1, a click on a window of monitor 2 reaches the application, a window moved to monitor 1 is adopted and back released; `pointer` gives the view of the monitor the pointer is on (monitor 2: its own windows adopted, monitor 1's flat); `all` as before; no criticals.

### 28.1 Confirmed on the real desktop (2026-11-24)

The user confirmed that the cube on one monitor only works (monitor under the pointer). Together with the separate workspaces per monitor (section 26 and 27) this is **Checkpoint 5 (v1.4.0)**: `checkpoints/cp5-v1.4.0-monitors.tar.gz`; installable bundle `dist/cube3d@andrzej-az.github.io.shell-extension.zip`.


### 28.2 The workspace flight with separate workspaces (2026-11-24)

Bug report: with separate workspaces per monitor `Ctrl+Alt+arrow` switched without animation (the manager switched the workspace and GNOME's slide was skipped on purpose). Fix: the shortcut handler (`_setsSwitch`) first changes the monitor's workspace (`sets.setCurrent`, so the windows swap at once) and then plays the existing cube flight on that monitor only (`playSwitch(from, to, done, {monitor})`, `enter({monitor})` creates one cube for it; the faces are mapped through the monitor's workspace list). A press during a flight on the same monitor goes on to the next workspace and retargets the flight; on another monitor it just switches. Tested headless on two monitors: the flight on monitor 2 only (one view, yaw 0 to 90 with the zoom out and back, then closed), three quick presses on monitor 1 went from workspace 0 to 6 (0, 2, 4, 6), no criticals.


### 28.3 Flights for switches made by GNOME (2026-11-24)

Request: also play the animation when GNOME itself switches the workspace. The manager reports a switch it did not make (`onExternalSwitch(slot, from, to)`, after its own state has been updated, only when the monitor's current workspace changes); the extension plays the same one-monitor cube flight (`_setsFlight`, also used by the shortcut). Without separate workspaces GNOME's own switches already played the flight through the animateSwitch hook. Tested headless on two monitors by activating workspaces from the shell: a switch to workspace 4 (monitor 1) flew on monitor 1's cube only (yaw to 180: two faces), a switch to workspace 5 (monitor 2) on monitor 2's cube only, with the monitors' current workspaces [4, 5], the focus on the last monitor, the cube closed afterwards and no criticals.


### 28.4 Dash-to-panel scrolling (2026-11-24)

Request: dash-to-panel switches workspaces when the mouse wheel is scrolled on its panel; handle it too. Reading its source (`panel.js`, `_onPanelMouseScroll`) shows that it calls GNOME's own `Main.wm._showWorkspaceSwitcher(display, 0, event, {get_name: () => 'switch---left' or 'switch---right'})` directly, which bypasses the keybinding handlers the extension had replaced; on its own it would switch to the neighbour of the *active* workspace, which with separate workspaces belongs to the other monitor. The extension now wraps `Main.wm._showWorkspaceSwitcher` itself: calls named `switch---left/right` or `switch-to-workspace-left/right` run the same logic as the shortcuts (`_leftRight`: the cube turns when it is open, each monitor switches inside its own workspaces with separate workspaces and flies, otherwise GNOME switches, wrapping round); every other name (for example `move-to-workspace-*`, up, down) goes to the original. The wrapper is removed on disable. Tested headless with dash-to-panel installed and separate workspaces on: the exact direct call with the pointer on monitor 2 switched monitor 2 from workspace 1 to 3 with the flight on monitor 2 only; a real wheel event on the panel of monitor 1 switched monitor 1 from workspace 0 to 2 with the flight on monitor 1 only; with the feature off a direct call switches 0 to 1 with the flight and wraps from the last workspace to the first; no criticals. (A wheel over a task icon is dash-to-panel's own icon scroll action and was not changed.)


## 29. Preferences as tabs (2026-11-24)

Request: refactor the settings with dash-to-panel's tab style. Its preferences (`/usr/share/gnome-shell/extensions/dash-to-panel@jderose9.github.com/prefs.js` and `ui/*.ui`) are an `Adw.PreferencesWindow` with one `AdwPreferencesPage` per topic (Position, Style, Behavior, Fine-Tune, About), each with an icon-name and a title, which libadwaita shows as tabs in the header bar; groups with titles inside, rows with the controls as suffixes, `window.set_search_enabled(true)`, a default size of 0 by 740. `prefsPage.js` now builds the same: **Cube** (View, Animation), **Appearance** (Behind the cube, Top and bottom), **Monitors** (Cube: where it shows and several cubes; Workspaces: separate workspaces and their number), **Controls** (Shortcuts, Mouse, Dragging windows), **About** (version, GNOME Shell versions, Reset all settings with an `Adw.AlertDialog`; the saved values `saved-*` and `prev-*` are not reset). `buildPreferences(window, settings, _, metadata)` returns `{page, pages, rows}`; a helper `choice` binds combo rows to string keys and `enableWhen` greys rows out while they do not apply. Tested headless: the five pages show as tabs with icons (screenshots of every page), a combo row writes its key, colour and image rows follow the mode, the separate-workspaces switch is insensitive with one monitor, the version is shown, and the shortcut validation and conflict test (`run_prefs.js`) is unchanged; `run_prefs3.js` replaces `run_prefs2.js`.


## 30. Code review (2026-11-24)

Done on request: look for long methods, dead code and redundant or unclear settings. Method: a script lists every method with its length, every method and field that is only mentioned once, every unused import and every schema key with its uses in the code and in the preferences; the findings were fixed with the test suites as the gate (single monitor: M3 zoom and tilt, mouse modifier, close-up gesture, tilt axis, cap visibility; two monitors: independent, panorama, together, primary only, workspace sets with and without the cube, cube on one monitor, the dash-to-panel scroll call, the preferences window and the shortcut checks), all unchanged and without criticals.

### 30.1 Long methods (lines before, after)

`CubeScene.enter` 101 to 9 (now `_configureOpening`, `_buildScene`, `_initialView`, `_attachSignals`, `_startOpening`), `_buildCaps` 65 to 22 (`_addCapTriangle`), `_teardown` 55 to 15 (`_disconnectAll`, `_releaseWindows`, `_releaseChrome`); `Cube3DImpl.enable` 93 to 14 and `disable` 42 to 21 (`_installShortcuts`, `_installGuards`, `_installSwitchAnimation`, `_installGate` and their uninstall twins); `WorkspaceSets.apply` 45 to 17 (`_tooBusy`, `_plan`, `_keepVisible`, `_activateFocusWorkspace`, `_parkTheRest`, `_restoreFocus`); `buildPreferences` 233 to 12 (`makeHelpers` and one function per page). The longest left are `_installShortcuts` (47, a list of keybindings), `makeHelpers` (78, a set of small row builders) and `controlsPage` (56, the shortcut rows), none with branching worth splitting.

### 30.2 Dead code removed

An unused handle for the opening animation (`_openId`) and its clean-up; the `window-left-monitor` connection (its handler only acted on entering a monitor; the handler lost its unused parameters); `currentFaceIndex`; `_gateId`; `WorkspaceSets.monitorCount` and `switchAtPointer` (replaced by the extension's own switch); the debug experiment `debug-no-unredirect` with its code and schema key (it had shown that direct scanout was not the cause of the flicker); duplicate parsing of the mouse modifier keys (now `CubeInput.parseMods`, used by the closed-cube gesture too); duplicate clean-up of the caps; a second `_busy = true` in the opening; the cube's access to the manager's private `_slots` and `_current` (now `monitorOfSlot`, `currents`) and the extension's access to the scene's private `_onlyMonitor` (now `flightMonitor`). Kept on purpose: `faceCount` and `independent` (inspection getters used by the tests), `__cube3d` (the test harness hook), the hidden `debug-open-trace` setting.

### 30.3 Settings: findings

All 34 schema keys are read by the code, none is dead. Redundant or unclear, and what was done:

| Setting | Finding | Done |
|---|---|---|
| `debug-no-unredirect` | an experiment that proved irrelevant | removed |
| `zoom-out-depth` (opening zoom) vs `restore-view` and `saved-zoom` | two ways to choose the opening zoom; the first is used only when the zoom is not remembered or none is saved | texts of "Opening zoom" and "Remember zoom" say so |
| `restore-view` and `saved-pitch` vs `pitch-angle` and `pitch-spring-back` | "Remember zoom" also remembers the tilt, but only when the tilt does not spring back; this was invisible | "Remember zoom" and "Tilt" explain it |
| `cube-mode`, `cube-monitors`, `separate-workspaces` | three settings that overlap: the several-cubes mode has no effect with one cube or with separate workspaces (which force independent cubes) | rows are greyed out when they cannot apply (already, since the tab rework); names stay (renaming a key would reset users' values) |
| `prev-dynamic` (string) and `prev-num` (int) | two hidden keys, one of them a string holding a boolean | left as they are (hidden, internal); one key holding both would be tidier |
| `animation-time` vs `switch-time` | two durations with similar names (open and close, workspace switch) | labelled in the preferences ("Open and close duration", "Switch duration") |
| `wrap-switching` | a rarely wanted switch that could simply be always on | kept, as asked for earlier |

### 30.4 Not done, for later

`cube.js` was one class of about 1400 lines; split in 1.6.0, see section 31. The extension class still reads a few private fields of the scene in tests only.


### 30.5 The workspace count follows the monitors (2026-11-24)

Request: detect the number of monitors and set 4 workspaces for one monitor and 8 for two. With separate workspaces on, `WorkspaceSets.start` now takes the count from the monitors in every case (`workspaces-per-monitor` times the number of monitors, at least one): dynamic workspaces are switched off and the count is set (the earlier values are kept in `prev-dynamic` and `prev-num` for restoring), and with one monitor that is all (the per-monitor logic starts at two). The manager restarts on `monitors-changed`, so plugging or unplugging a monitor changes the count and starts or stops the logic; the notification says the new count. The preferences let the switch and the number be set with one monitor. Tested headless: one monitor, feature on: 4 workspaces, dynamic off, logic inactive, feature off restores dynamic workspaces; two monitors: 8; unplugging the second monitor (the shell's monitor list replaced and `monitors-changed` emitted) gave 4 workspaces and the logic off, plugging it in again 8 and on, with notifications "4 workspaces for 1 monitor" and "8 workspaces for 2 monitors", no criticals. Note: removing workspaces moves their windows to the last remaining workspace (Mutter), and when the second monitor returns the windows start again on the first workspaces of their monitors.


## 31. Splitting cube.js (2026-11-24, 1.6.0)

Request: split `cube.js`. A module that imports another local module statically gets an unstamped URL, which GJS caches, so edits would not show after `./reload.sh`. Solution: `extension.js` imports only `boot.js` (stamped); `boot.js` imports all modules with the same stamp and copies the members of the mixin objects (`ViewsMixin`, `DecorMixin`, `WindowsMixin`, `DragMixin`, with getters, through `Object.getOwnPropertyDescriptors`) onto `CubeScene.prototype`, then returns the `Cube3DImpl`. Files: `cube.js` 666 lines (constructor, enter/exit/destroy, zoom, tilt, rotation, flights, rebuild, teardown), `views.js` 222, `windows.js` 264, `decor.js` 253, `drag.js` 77. Each module imports the shell resources it uses; helper functions moved with their users (`parseColor` and `paintCover` to `decor.js`, `norm` to `views.js`). One bug found by the suites: `paintCover` used `Gdk`, which the scan of method bodies missed (ReferenceError on opening the cube); fixed by importing it in `decor.js`. Gate: single monitor `test_m3`, `test_dragkey`, `test_gate`, `test_tilt_axis`, `test_caps` and two monitors `test_independent`, `test_panorama`, `test_m6s`, `test_m6p`, `test_sets`, `test_sets_cube`, `test_cubemon` all give the same results as before with no JS errors. Not run: the preferences scripts (prefs files untouched) and the real-session check, which needs one logout/login for the new `extension.js`. `build.sh` now packs the new files and `sets.js`.

Release 1.6.0 (module split) is in `releases/cube3d-1.6.0/` (bundle, source archive, docs, SHA256SUMS).


## 32. Overview per monitor (2026-11-25, 1.7.0)

Request: with separate workspaces per monitor, make GNOME's Overview show each monitor only its own workspaces. Before: each monitor's strip and thumbnail bar listed all 8 workspaces, and windows shown on all workspaces (the current ones of a monitor) appeared in every strip entry of that monitor. Research (shell sources read from the running shell): `WorkspacesDisplay` creates one view per monitor on every Overview show (so no live rebuild is needed); `WorkspacesView` lays out exactly the actors in its `_workspaces` array and reads the scroll adjustment as a workspace index; `ThumbnailsBox` works from its `_thumbnails` list; both decide which windows they show in `_isMyWindow`. Solution (`overview.js`, class `OverviewFilter`, installed by `impl.js` next to the sets): each monitor gets its own scroll adjustment in "own workspace" units (position of the monitor's current workspace among the workspaces it owns), the views and thumbnail boxes keep only owned workspaces, `_isMyWindow` uses the workspace the sets record for a window, the persistent thumbnail bar of the primary monitor is rebound to its monitor's adjustment, and a `switch-workspace` handler scrolls every strip to its monitor's current workspace. Patched: `Workspace._isMyWindow`, `WorkspaceThumbnail._isMyWindow`, `WorkspacesView` (`_updateWorkspaces`, `getActiveWorkspace`, `_scrollToActive`, `_updateVisibility`, `_onScrollAdjustmentChanged`, `_getFirstFitAllWorkspaceBox`), `WorkspacesDisplay` (`_updateWorkspacesViews`, `_switchWorkspaceBegin`, `_onKeyPressEvent`), `ThumbnailsBox` (`_createThumbnails`, `addThumbnails`, `_workspacesChanged`, `_updateIndicator`). Every patch calls the original when the feature is off; `uninstall()` restores them. Tested (`tests/test_overview.py`, two virtual monitors): strips and thumbnails hold workspaces 0,2,4,6 and 1,3,5,7, windows are counted on their own workspace, setting a monitor's current workspace scrolls its strip and indicator, clicking a thumbnail activates that workspace for that monitor, closing the Overview keeps the state, and with the feature off the stock Overview returns; screenshots checked; no criticals; all earlier suites unchanged. Not covered: the workspace dots in the top bar still count all 8 workspaces; wheel scrolling over the Overview goes through GNOME's own switch and was not tested; touch swipe and the page keys are switched off in this mode; drag of a window onto a thumbnail was not tested; checked on the headless shell only, not yet on the real session. Risk: private shell API (R8); a GNOME update can change these methods.


### 32.1 Stacking after a focus change (2026-11-25, 1.7.1)

Report: with several windows on one monitor and one on top, moving the focus to the other monitor and back left a different window on top and focused. Reproduced headless (`tests/test_focusstack.py`, four windows cascaded on monitor 1, one on monitor 2, real pointer clicks): after the click on monitor 2 the stack went from A C D B to A C B D (the top window dropped below its neighbour), so the click back landed on D. Cause: `WorkspaceSets.apply` sticks, unsticks and activates workspaces and Mutter restacks while doing so. Fix: `apply` records the stacking of the managed windows (`_stacking`) and raises them bottom to top again when the order changed (`_restoreStacking`), after `_restoreFocus`. After the fix the order stays A C D B (E on the other monitor) through three rounds and the click back focuses the window that was on top. The sets and cube suites are unchanged, no criticals.


### 32.2 The wheel switches one monitor (2026-11-25, 1.7.2)

Report: in the Overview with two monitors, switching workspaces moved both monitors. Tested every path headless (`tests/test_ovswitch.py`): Ctrl+Alt+Right, thumbnail click and Page Down already moved only one monitor; the mouse wheel (GNOME's `WindowManager.handleWorkspaceScroll`, used by the Overview and the top bar) moves to the neighbour of the active workspace in the global order, which alternates between the monitors (wheel on monitor 2 from workspace 3 went to 4, which is monitor 1's). Fix in `overview.js`: while the sets are active `Main.wm.handleWorkspaceScroll` is replaced by a version that finds the monitor under the pointer and calls `setCurrent` for the next or previous workspace that monitor owns (no wrap, 250 ms throttle, smooth scrolling ignored as in GNOME); `uninstall()` puts GNOME's back. Tested: three wheel steps on monitor 2 went 3, 5, 7 and stopped, a step on monitor 1 moved only monitor 1, wheel up went back; no criticals.


### 32.3 Workspaces on all monitors are switched on by the feature (2026-11-25, 1.7.3)

Before, "Separate workspaces" returned silently when GNOME had "workspaces on primary display only", so the toggle did nothing. Now `WorkspaceSets.start` treats both GNOME prerequisites alike (`_fixSettings`): workspaces on all monitors and a fixed number of workspaces; it sets what is missing, queues one restart and starts once they took. The old values are kept in `prev-primary-only` (a string: empty means untouched, so a value that was already right is not "restored" to something else), `prev-dynamic` and `prev-num`; `_restoreSettings` gives all three back when the feature is switched off (not when the extension is disabled). Safeguards: after five failed attempts (`_fixTries`) it stops, notifies once and waits; the counter resets on `monitors-changed`, on success and on switching off. Tested headless (`tests/test_sets_primary.py`, two monitors): primary-only and dynamic on, feature on gives all-monitor workspaces, 8 workspaces, active, values remembered; off gives primary-only, dynamic and 2 workspaces back; with the settings already right nothing is remembered or changed on the way out; with something forcing the setting back the feature gives up after 5 tries (tries 6, inactive, stable for 2.5 s) and switching off restores the remembered value; no criticals. Review notes applied from the patch review: version 1.7.3 (the patch had the number 1.7.2), the retry counter reset on monitor changes, one notification when giving up.

## 33. Separate workspaces move to their own extension (2026-11-25)

The user reported that the Overview patches did not work on the real desktop and that the Overview became slow; it could not be reproduced headless (with dash-to-panel the opening took 290 to 330 ms with and without the patches, slow frames the same, no errors in the session log). Decision: separate workspaces per monitor are developed as their own extension, `../monitor-workspaces` (uuid `monitor-workspaces@az.local`), debugged on their own and merged back into Cube3D when ready. It holds `sets.js` (unchanged), the shortcut and panel-scroll handling, the wheel per monitor and the Overview filter as an option that is off by default. Cube3D is unchanged for now (it still has its own copy); while testing the new extension Cube3D's "Separate workspaces" should stay off, because both set handlers for the same shortcuts. The test harness gained `M0_LINK_SRC` (link extension sources from other folders into the test session) and the probe windows now use the cairo renderer (`GSK_RENDERER=cairo`): after the test shell was left running, they wrote 6 GB of Vulkan "device lost" warnings into the scratchpad and filled /tmp.


## 34. The switch happens under the cube (2026-11-26, 1.7.4)

Report: Ctrl+Alt+Arrow first changed dash-to-panel's window list, then played the cube flight. The user's dash-to-panel has "isolate workspaces" and "isolate monitors" on and app grouping off, so its taskbar lists the windows of the current workspace and rebuilds on every workspace switch. Cube3D switched first (`sets.setCurrent`, or GNOME's own switch) and started the flight afterwards; building the cube took about 130 to 180 ms in the test shell. Change in `impl.js`: `_setsSwitch` and the closed-cube branch of `_leftRight` start `scene.playSwitch(from, to)` first and switch in `_afterFirstFrame` (after the next `after-paint` of the stage, at the latest after 300 ms); a press during a flight still retargets it as before; the flight conditions moved to `_setsFlightOk`. The open cube already places windows by the workspace the sets record, so the switch underneath does not move them. Test `tests/test_deferswitch.py` (two monitors, dash-to-panel): the cube is painted 2 to 6 ms before the switch with and without separate workspaces, on either monitor; the switch reaches the right workspace and the cube closes; three quick presses end three workspaces on; 11 of 11, no criticals. All earlier suites unchanged. Not checked: the panel on the cube faces is a live copy, so the old face may show the new window list during the flight; if that is visible, the next step is a still snapshot of the panel for the flight.


### 34.1 Still panels on the old face (2026-11-26, 1.7.5)

After 1.7.4 the user still saw dash-to-panel switch before the cube turned. Cause: the flight starts flat, and while the cube is flat Cube3D shows the real panels instead of the copies on the front face (`_updateChromeLive`), so the real, live taskbar changed at the switch; once the cube moved, every face carried a live copy, the old face included. Fix: `playSwitch` takes still pictures of the panels before the scene is built (`_snapshotChrome`: `global.stage.paint_to_content(rect, scale, null, NO_CURSORS)` per strut actor; `Clutter.Actor.paint_to_content` exists only for window actors in GNOME 50 and the stage call takes a color state as third argument), puts them on the face of the old workspace of every cube in place of the live clones (`_freezeChromeOn`) and keeps the real panels hidden for the flight (`_chromeFrozen`, reset in `_teardown`). Test `tests/test_panelfreeze.py` (two monitors, dash-to-panel with isolated workspaces and monitors, no grouping): the taskbar list really changes with the switch; at the switch the old face carries still pictures, the new face live clones, the real panels are hidden; afterwards the cube is closed and nothing stays frozen; the screenshot right after the switch shows the old list (WinA, WinB) on the turning face and the new list (WinC) after the flight; no criticals. `test_deferswitch.py` 11/11 with and without dash-to-panel; all earlier suites unchanged.


### 32.4 Overview fix for dash-to-panel copied from Monitor Workspaces (2026-11-26, 1.7.6)

The fix made in `../monitor-workspaces` (0.2.0) is now in Cube3D's `overview.js` too: `_bindView` gives every `WorkspacesView` its monitor's adjustment from `_updateWorkspaces` (whoever built the view), `addThumbnails` binds the thumbnail box, and the `WorkspacesDisplay._updateWorkspacesViews` patch is gone. The two files now differ only in the wheel handling, which Cube3D keeps in `overview.js`. Test `tests/test_overview_static.py` (Cube3D version of the Monitor Workspaces test): the wheel on one monitor leaves the other still in every frame and pixel, both ways, with and without dash-to-panel; `test_overview`, `test_ovswitch`, `test_sets`, `test_sets_cube`, `test_cubemon`, `test_independent`, `test_deferswitch` and `test_panelfreeze` unchanged, no criticals.


## 35. Flights that do not skip under load (2026-11-27, 1.7.7)

Request: on a busy system the switch animation may not play properly; play it anyway, even if it takes longer. Cause: the flight (zoom out and in with `_tween`, the turn with `root.ease`) ran on Clutter timelines with a fixed duration in real time, so late frames were skipped and the animation still ended on time; the timelines also started before the cube's first frame was drawn. Change in `cube.js`: `_paced(duration, mode, onFrame, onDone)` drives an animation from the frame clock and advances it by the time since the last frame, capped at `PACE_STEP_MS` (1000/30); the first frame is drawn at progress 0. `_tween` and `rotateToFaceNumber` take `{paced: true}`, used only by `playSwitch` and `_playTo`; `stopAnimation` and `_teardown` stop a paced turn. Easing is computed by `eased()` for the modes in use. Test `tests/test_pacedflight.py` (one monitor; load simulated by a busy wait of 80 ms before every paint while the cube is open): normal speed 639 ms, 37 positions, at most 6.7 degrees per frame (before: 638 ms, same); under load 1668 ms, 19 positions, at most 13 degrees per frame (before: 668 ms, 8 positions, up to 29 degrees); the switch reaches the right workspace; no criticals. All suites pass on GNOME 51.1, which this PC now runs (the test helper only declared 50, so the test shell did not load it until fixed); the test shell also gets its own XDG cache and state folders, because Evolution's address book service in it touched the real `~/.cache`.


### 35.1 Windows vanished from the old face on GNOME 51 (2026-11-27, 1.7.8)

Report after 1.7.7: when the flight starts all windows collapse. Not caused by 1.7.7 (the code before it shows the same) but by GNOME 51 (Mutter 51), installed the same day: frame by frame, the window actors of the old workspace are visible in the first flight frame and hidden (`visible` false) from the next frame on, after the workspace switch that since 1.7.4 happens under the open cube; `_onWorkspaceSwitched` and `_reshowSoon` re-showed them on GNOME 50, where Mutter hid them before those ran. Experiments ruled out drawing problems: a window actor moved out of the window group still draws, clones draw, the open cube shows windows. Fix in `windows.js`: `_adopt` connects `notify::visible`; `_keepShown` shows the actor again before the next redraw (a `BEFORE_REDRAW` later) while the cube is open, the actor is managed and the window is not minimized; `_releaseWindows` sets `_releasing` so GNOME's own visibility is restored on close. Test `tests/test_flightwindows.py` (one and two monitors, plain and separate workspaces): no flight frame with a hidden window on the cube, after the flight the windows are GNOME's again (hidden on the old workspace, back in the window group), a window minimized on the front face stays hidden; no criticals. Known, older: a window minimized on a side face stays visible on the cube until it closes. All suites pass.


## 36. Clickable panels while the cube is open (2026-11-27, 1.7.9)

Request: make dash-to-panel usable again once Super+C's animation has finished, without breaking anything. Since 14.5 the real panels are hidden (opacity 0, removed from picking) while the cube is open and the faces carry clones, so that nothing invisible can be clicked; 18 made them live only at exactly 1:1 and aligned. Change: `_updateChromeLive` now asks `_cubeStill()` (open, resting on a face, no opening or closing (`_busy`), no flight (`_transition`, `_chromeFrozen`), no view tween, no paced or eased turn (`_target`, `_rotTl`, the root's transition), no drag (`_dragging`, set by `input.js`)); when still, the real panels are shown flat and pickable at their own place (they sit above the cube in the stage, so they draw over it) and the front face's copies are hidden; the side faces keep their copies. Turns announce their end (`rotateToFaceNumber`'s `finished`), the opening animation too; `_chromeLive` starts unknown so the first update always applies (otherwise the real panel stayed visible during the opening). Clicks and scrolls on the real panel are not taken by the cube's input handler (the panel is not part of the cube). Test `tests/test_livepanel.py`, with and without dash-to-panel: copies during the opening, real panel shown and picked after it, front copy hidden and side copies shown, a click on the clock opens the calendar menu with the cube still open, copies while turning and zooming and the real panel back when resting, normal after closing; 9 of 9, no criticals. All suites pass.


### 36.1 The live panel on the cube's side (2026-11-27, 1.7.10)

The user wants the panel on the face, not flat over the cube. While the cube is still, the real panel's outermost container in GNOME's UI layer (the panel box for the stock panel; dash-to-panel's own container, which clips its panel, so the clip has to move with it) gets a custom transformation that draws it exactly where its copy on the front face is drawn (`_putOnFace`): with `G` the product of `get_transform()` from an actor to the stage (`_toStage`; `get_transform()` includes the allocation offset, a custom transformation does not), the container's transformation is `rel^-1 · G(clone) · G(uiGroup)^-1 · T(-allocation)`, `rel` being the panel's transformation within the container. The composition was found by measurement (Clutter's own `get_abs_allocation_vertices` of panel and copy), after two wrong guesses. The 3D pick sends clicks to the panel there. GNOME computes struts from the on-screen position of panels (`LayoutManager._updateRegions`), so while a panel is on a face `_updateRegions` is replaced by a stub that only notes that an update is due (a queued update is cancelled too) and is put back and run at once when the panels are flat again (`_holdStruts`, `_releaseStruts`); `_chromeFlat` takes every container back. Test `tests/test_panelonface.py`, one and two monitors, with and without dash-to-panel: the panel is on the face and live; work area and window rectangles unchanged; 0 pixels differ between the real panel and its copy; a click on the clock where it is drawn opens the calendar; while turning the panel is flat and hidden and on the new front face afterwards; after closing the containers have their own transformations again, `_updateRegions` is GNOME's, work area and windows unchanged; 8 of 8, no criticals. With cubes on both monitors both dash-to-panel panels land on their copies to the pixel and neither work area changes. All suites pass.


### 36.2 dash-to-panel's previews next to the panel on the face (2026-11-27, 1.7.11)

Report after 1.7.10: dash-to-panel's window popups appear outside the cube. Its `PreviewMenu` (a child of the UI group per panel) places its outer frame at a fixed distance from the monitor edge (`_updateClip`) and the preview row horizontally from the task button's transformed allocation, which is already on the face. Fix (`_popupsAlong`, `_popupsFlat` in `windows.js`): when a panel goes onto the face, its on-screen extents before and after are compared and every `PreviewMenu` of that panel gets `translation_x/y` by as much as the panel's inner edge moved (bottom panel: its top edge; top, left, right likewise); dash-to-panel animates only the inner `menu`, so the outer frame's translation is free. Reset when the panel goes flat and on close. Guards: no shift and no transformation with non-finite numbers (the first two-monitor flight run logged 8 warnings about NaN translations before that). Test `tests/test_dtppreviews.py`: closed cube previews right above the panel; open and still, they open with their bottom edge within 30 px of the panel's top edge on the face, well above the bottom of the screen; no shift left after closing; 6 of 6 on one and two monitors, no criticals. The panel suites and the core suites pass.


### 36.3 Popups on the face (2026-11-27, 1.7.12)

Report after 1.7.11, with a screenshot: ArcMenu opened flat and partly outside the cube; "arcmenu, windows preview etc, everything should be inside the cube and rendered accordingly". Design (`popups.js`, `PopupsMixin`): while the panels are on the front face, every child of the UI layer except the window groups, the Overview, the lock screen, the screenshot UI, the dummy cursor, lightboxes, screen transitions and Cube3D's own actors gets the transformation that maps flat screen coordinates onto its monitor's front face (the face's local coordinates are flat ones), also children added later and on every allocation change (`notify::allocation`). Popups lay themselves out from the panel's on-screen geometry, so while anything is on a face, `Clutter.Actor.prototype.get_transformed_position/size/extents` and `get_abs_allocation_vertices` give JavaScript callers the flat answer for actors under a container on a face (the chain up to that container times the container's usual transformation); Mutter's own drawing and picking use the real one, and GNOME's strut calculation sees the flat panel as well. Clutter applies a custom transformation around the actor's pivot point; GNOME's popup frames (BoxPointer, also ArcMenu's) put it at the arrow for their open animation, so the pivot is taken out on both sides (the first run drew ArcMenu skewed, partly outside the face). `_faceClear` puts everything back and removes the replaced methods. The preview shift of 36.2 is gone. Test `tests/test_popupsonface.py` (dash-to-panel and ArcMenu, one and two monitors): panel live on the face; dash-to-panel's previews, the calendar menu and ArcMenu open inside the front face, transformed with it; a point in the middle of the drawn ArcMenu picks it; after closing no child of the UI layer keeps a custom transformation and the flat answers are off; 8 of 8, no criticals (an error logged by ArcMenu's own search code at startup is not counted). The older `test_dtppreviews.py` and `test_livepanel.py` measured through the methods that now answer flat on purpose and checked earlier designs; they moved to `tests/retired/`. All other suites pass.


## 37. Prepared for extensions.gnome.org (2026-11-29, 1.8.0)

Request: prepare the extension for submission. Checked against the review guidelines (gjs.guide, read the same day). Fixed: `decor.js` imported Gdk in GNOME Shell (only for `Gdk.cairo_set_source_pixbuf`); pictures are now decoded with GdkPixbuf (scaled to 2048 px), saved once as PNG in `~/.cache/cube3d/<sha1 of path and mtime>.png` and loaded with `Cairo.ImageSurface.createFromPNG`. One-shot sources that `disable()` could not remove are now tracked: the edge-drag restore timer (removed in `destroy()`, so it still runs after the cube closes), the re-show after a switch, the laters of `_keepShown` (removed in `_disconnectAll`), the runaway stop of the sets, the poll after a drag, the thumbnail rebuild of the Overview filter, and the first-frame helper of the deferred switch. The development loader (stamped dynamic imports, `globalThis.__cube3d` for the tests) stays for `./build.sh dev` and `./reload.sh`; the release bundle uses `release/extension.js` with static imports and no global, and `impl.js` receives all modules from the loader. New UUID `cube3d@andrzej-az.github.io` (the user's GitHub account), `url` https://github.com/andrzej-az/gnome-cube3d, `version` removed from metadata, GPL-2.0-or-later (`COPYING`, SPDX headers), `build.sh` builds the release by default and installs it as a copy. The user was told that the guidelines reject AI-generated extensions and require that the developer can explain the code; they chose to prepare it anyway and decide later. Tests: all suites pass with the development loader (renamed UUID); the release zip installed as a copy in the test shell is active without a global, opens and closes with Super+C, puts the panel on the face, switches workspaces, and after `disable()` leaves no Cube3D actor and every replaced GNOME function is the original again (switcher, wheel handler, switch animation, strut calculation, Clutter's geometry methods); enabling again works. Not done: ESLint (not installed; `npx` would download it).
