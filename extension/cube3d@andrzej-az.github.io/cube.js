// SPDX-License-Identifier: GPL-2.0-or-later
// Cube scene: builds a prism from workspaces. Real window actors are re-parented into per-face
// containers; the 3D transform lives on the containers (never on the window actors). The scene is
// assembled from this core and the mixins decor.js, windows.js, drag.js and views.js (see boot.js).
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import Shell from 'gi://Shell';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {TilePreview} from 'resource:///org/gnome/shell/ui/windowManager.js';

// Frame-paced animations (workspace-switch flights): every frame advances by the time since the last
// frame, but by PACE_STEP_MS at most, so a slow system makes the flight slower instead of skipping it.
const PACE_STEP_MS = 1000 / 30;
function eased(mode, p) {
  switch (mode) {
    case Clutter.AnimationMode.EASE_OUT_QUAD: return 1 - (1 - p) * (1 - p);
    case Clutter.AnimationMode.EASE_IN_OUT_CUBIC: return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    case Clutter.AnimationMode.EASE_OUT_CUBIC: return 1 - Math.pow(1 - p, 3);
    default: return p;
  }
}

export class CubeScene {
  constructor(settings) {
    this._settings = settings;
    this._root = null;
    this._moved = [];      // window entries {actor, parent, wasVisible, clones, face, ids}
    this._winByActor = new Map();
    this._faces = [];      // every face of every view: {actor, ws, index, view, layer, windows, chromeClones}
    this._views = [];      // one cube per monitor: {index, mon, geom, host, root, faces, zoomScale}
    this._spanning = false;
    this._busy = false;
    this._target = null;      // unbounded face number we are animating to (or null)
    this._token = 0;
    this._syncing = false;
    this._nearest = null;
    this._zoom = 0;           // how far the cube is moved away from the viewer, px (0 = 1:1)
    this._zoomTarget = 0;
    this._pitch = 0;          // user tilt, degrees
    this._viewTween = null;
    this.onFlat = null;       // asks the owner to close the cube (zoom reached 1:1, cancel)
    this.onClosed = null;     // called after the scene was torn down
  }

  // Reduce motion (FR-41): GNOME's animations switch turns every duration into 0.
  _ms(ms) { return St.Settings.get().enable_animations ? ms : 0; }

  get isOpen() { return this._root !== null; }

  get busy() { return this._busy; }

  get settings() { return this._settings; }

  get root() { return this._root; }

  get faces() { return this._faces; }

  // yaw in degrees: the face index * theta that currently faces the viewer
  get yaw() { return -this._root.rotation_angle_y; }

  set yaw(v) { this._root.rotation_angle_y = -v; this._syncRoots(); }

  enter({animate = true, pitch = null, zoom = null, transient = false, monitor = undefined} = {}) {
    if (this._root || this._busy) return;
    const t0 = GLib.get_monotonic_time() / 1000;
    this._configureOpening({transient, monitor});
    this._buildScene(animate);
    this._initialView();
    this._attachSignals();
    if (this._settings.get_boolean('debug-open-trace')) this._traceOpen(t0);
    this._startOpening({animate, pitch, zoom});
  }

  // Which monitors get a cube, which modes apply, the geometry of the lead monitor.
  _configureOpening({transient, monitor}) {
    this._onlyMonitor = monitor;                   // a cube on this monitor only (the workspace-switch flight)
    this._transient = transient;                   // a quick look: do not remember its zoom
    const wm = global.workspace_manager;
    this._enterWs = wm.get_active_workspace_index();
    this._exitAfter = false;
    this._sets = this.sets?.active ? this.sets : null;
    // Workspaces on all monitors: a cube per monitor (spanning). Workspaces on the primary monitor
    // only: a cube on the primary monitor, the other monitors stay flat.
    this._spanning = Main.layoutManager.monitors.length > 1 &&
      !new Gio.Settings({schema_id: 'org.gnome.mutter'}).get_boolean('workspaces-only-on-primary');
    if (this._sets && !this._spanning) this._sets = null;
    this._enterSlotWs = this._sets ? this._sets.currents : null;
    // which monitors get a cube (setting cube-monitors); the first is the lead monitor
    this._viewMons = this._pickViewMonitors();
    this._leadMon = this._viewMons[0];
    this._independent = this._viewMons.length > 1 &&
      (this._sets || this._settings.get_string('cube-mode') === 'independent') ? true : false;
    this._geom = this._computeGeometry(this._leadMon);
  }

  // Cubes, faces, windows and chrome clones, and the backdrop and caps.
  _buildScene(animate) {
    this._chrome = this._collectChrome();
    this._chromeState = [];
    this._chromeLive = undefined;                    // unknown: the first _updateChromeLive applies its state
    this._makeViews();
    this._buildFaces();
    if (animate) this._busy = true;                  // the caps wait for the end of the opening animation
    this._buildDecor();
    // Real panels / docks are hidden (opacity + removed from picking) while the cube moves; every
    // face shows clones of them (FR-7). Layout and struts stay untouched. While the cube is still
    // the real chrome is shown again, flat and clickable (_updateChromeLive, _cubeStill).
    for (const a of this._chrome) this._chromeState.push({a, opacity: a.opacity});
  }

  // Flat, untilted, every cube on its own current face.
  _initialView() {
    this._zoom = this._zoomTarget = 0;
    this._pitch = 0;
    this._setInitialYaws(this._enterWs);
    this._applyView();
    this._sortFaces();
    this._nearest = Math.round(this.yaw / this._geom.theta);
    this._updatePickable();
    this._updateChromeLive();
    this._syncRoots(true);
    // every cube reports its own turning; the focus cube also drives the workspace
    for (const v of this._views)
      v.notifyId = v.root.connect('notify::rotation-angle-y', () => this._onViewYaw(v));
  }

  // Shell overrides and the signals that keep the cube in step with GNOME.
  _attachSignals() {
    const wm = global.workspace_manager;
    // While the cube is open the cube itself is the workspace-switch animation: suppress GNOME's
    // (it would clone windows and hide the real actors) and follow every workspace change.
    this._origShouldAnimate = Main.wm._shouldAnimate;
    Main.wm._shouldAnimate = () => false;
    // GNOME's edge-tiling preview lives in window_group, below the cube, and restacks itself
    // relative to a window actor that now lives in a face: it would only print Clutter criticals.
    this._origTileOpen = TilePreview.prototype.open;
    TilePreview.prototype.open = function () {};
    this._wmIds = [
      global.window_manager.connect('switch-workspace', (w, from, to) => this._onWorkspaceSwitched(to)),
      global.window_manager.connect('map', (w, actor) => this._adopt(actor)),
      global.window_manager.connect('unminimize', (w, actor) => this._layoutWindow(actor)),
    ];
    this._wsIds = [
      wm.connect('workspace-added', () => this._queueRebuild()),
      wm.connect('workspace-removed', () => this._queueRebuild()),
      wm.connect('notify::n-workspaces', () => this._queueRebuild()),   // removal by setting emits only this
    ];
    // a window entering a monitor changes cube; the other two drive the edge drag
    this._grabIds = [
      global.display.connect('window-entered-monitor', (d, mon, win) => this._windowEnteredMonitor(win)),
      global.display.connect('grab-op-begin', (d, win, op) => this._grabBegin(win, op)),
      global.display.connect('grab-op-end', () => this._grabEnd()),
    ];
    this._decorIds = ['backdrop-mode', 'backdrop-color', 'backdrop-image', 'caps-enabled', 'cap-mode', 'cap-color', 'cap-image']
      .map(k => this._settings.connect(`changed::${k}`, () => this._buildDecor()));
  }

  // The opening animation (or a jump): zoom and tilt from the remembered view or the settings.
  _startOpening({animate, pitch, zoom}) {
    const S = this._settings;
    const restore = S.get_boolean('restore-view');
    const saved = S.get_double('saved-zoom');
    const zoomFrac = restore && saved >= 0 ? saved : S.get_double('zoom-out-depth');
    const pitchRest = restore && !S.get_boolean('pitch-spring-back') ? S.get_double('saved-pitch') : S.get_double('pitch-angle');
    const pitchT = pitch ?? pitchRest;
    const zoomT = zoom ?? Math.min(1, zoomFrac) * this._geom.zoomMax;
    if (!animate) {
      if (pitch !== null || zoom !== null) this.setView({pitch: pitch ?? 0, zoomDepth: zoom ?? 0});
      return;
    }
    this._zoomTarget = zoomT;
    // The resting tilt is applied at once; it takes effect with the zoom (the tilt factor is 0 when
    // flat), so the top of the cube shows early in the opening instead of at the end.
    const start = () => {
      this._pitch = pitchT;
      this._tween({zoom: zoomT}, this._ms(S.get_int('animation-time')), Clutter.AnimationMode.EASE_OUT_CUBIC,
        () => { this._busy = false; this._updateChromeLive(); });
    };
    if (this._ms(1) === 0) start();
    else this._afterWarm(() => { if (this._root) start(); });   // the first frames stay flat (and paint the caps), then the animation clock starts
  }

  // Bug-report helper (setting debug-open-trace): journal line with the frames of the opening animation.
  _traceOpen(t0) {
    const rows = [];
    const st = global.stage;
    const id = st.connect('after-paint', () => {
      const f = this._faces.find(f => f.index === this._mod(this._nearest ?? 0, this._geom.F));
      rows.push([Math.round(GLib.get_monotonic_time() / 1000 - t0), Math.round(this._zoom), Math.round(this._pitch * 10) / 10,
        this._chromeLive ? 'live' : 'clone', f ? f.actor.opacity : -1,
        this._views.map(v => (v.capTris?.top?.[0]?.opacity ?? '-') + '/' + (v.capTris?.bottom?.[0]?.opacity ?? '-')).join(' ')]);
      if (rows.length >= 40 || !this._root) {
        st.disconnect(id);
        log(`cube3d open trace (ms, zoom, pitch, chrome, frontFaceOpacity, caps top/bottom per view):\n${rows.map(r => r.join(' ')).join('\n')}`);
      }
    });
  }

  // --- view: zoom (= moving the cube away from the viewer and back) and tilt ------------------

  get zoom() { return this._zoom; }

  get zoomMax() { return this._geom.zoomMax; }

  get pitch() { return this._pitch; }

  // The tilt fades out towards 1:1 so that the nearest zoom is exactly the flat desktop.
  _tiltFactor() {
    if (this._transient) return 1;                 // the close-up drag may look up and down at 1:1 too
    const t = Math.max(0, Math.min(1, this._zoom / (0.15 * this._geom.zoomMax)));
    return t * t * (3 - 2 * t);
  }

  _applyView() {
    const rx = -this._pitch * this._tiltFactor();      // positive tilt = look down on the top of the cube
    for (const v of this._views) {
      v.tilt.translation_z = -this._zoom * v.zoomScale;
      v.tilt.rotation_angle_x = rx;
    }
    this._syncRoots();
    this._updateCaps();
    this._updateChromeLive();
  }

  // Developer/test hook, unclamped.
  setView({pitch, zoomDepth}) {
    this._stopViewTween();
    if (pitch !== undefined) this._pitch = pitch;
    if (zoomDepth !== undefined) this._zoom = this._zoomTarget = zoomDepth;
    this._applyView();
  }

  _stopViewTween() {
    if (!this._viewTween) return;
    const tl = this._viewTween;
    this._viewTween = null;
    tl.stop();
  }

  // A frame-paced animation (see PACE_STEP_MS): onFrame(easedProgress) every frame, the first one at 0,
  // then onDone. Returns the timeline (stop() cancels it without onDone).
  _paced(duration, mode, onFrame, onDone) {
    const tl = new Clutter.Timeline({duration: 3600000, actor: this._root});   // only the frame clock
    let p = 0, last = -1;
    tl.connect('new-frame', () => {
      const now = GLib.get_monotonic_time() / 1000;
      if (last >= 0) p = Math.min(1, p + Math.min(now - last, PACE_STEP_MS) / duration);
      last = now;
      onFrame(eased(mode, p));
      if (p >= 1) { tl.stop(); onDone?.(); }
    });
    tl.start();
    return tl;
  }

  _tween({zoom = this._zoom, pitch = this._pitch}, duration, mode, onDone, {paced = false} = {}) {
    this._stopViewTween();
    if (duration <= 0) {                               // reduce motion: jump
      this._zoom = zoom; this._pitch = pitch; this._applyView();
      onDone?.();
      return;
    }
    const z0 = this._zoom, p0 = this._pitch;
    if (paced) {
      const tl = this._paced(duration, mode, e => {
        this._zoom = z0 + (zoom - z0) * e;
        this._pitch = p0 + (pitch - p0) * e;
        this._applyView();
      }, () => {
        if (this._viewTween !== tl) return;
        this._viewTween = null;
        this._zoom = zoom; this._pitch = pitch; this._applyView();
        onDone?.();
      });
      this._viewTween = tl;
      return;
    }
    const tl = new Clutter.Timeline({duration, actor: this._root});
    tl.set_progress_mode(mode);
    tl.connect('new-frame', () => {
      const t = tl.get_progress();
      this._zoom = z0 + (zoom - z0) * t;
      this._pitch = p0 + (pitch - p0) * t;
      this._applyView();
    });
    tl.connect('completed', () => {
      if (this._viewTween !== tl) return;
      this._viewTween = null;
      this._zoom = zoom; this._pitch = pitch; this._applyView();
      onDone?.();
    });
    this._viewTween = tl;
    tl.start();
  }

  // Zoom by steps (positive = away from the cube view, i.e. the cube gets smaller).
  zoomBy(steps) {
    if (!this._root || this._busy) return;
    const step = this._settings.get_double('zoom-step') * this._geom.zoomMax;
    this.zoomTo(this._zoomTarget + steps * step);
  }

  zoomTo(depth) {
    if (!this._root || this._busy) return;
    this._zoomTarget = Math.max(0, Math.min(this._geom.zoomMax, depth));
    this._tween({zoom: this._zoomTarget}, this._ms(180), Clutter.AnimationMode.EASE_OUT_QUAD, () => {
      if (this._zoomTarget === 0 && this._settings.get_boolean('auto-flatten')) this.onFlat?.();
    });
  }

  // Direct manipulation (pinch): no animation.
  zoomImmediate(depth) {
    if (!this._root || this._busy) return;
    this._stopViewTween();
    this._zoom = this._zoomTarget = Math.max(0, Math.min(this._geom.zoomMax, depth));
    this._applyView();
  }

  setPitch(deg) {
    if (!this._root || this._busy) return;
    this._stopViewTween();
    this._pitchTarget = null;
    this._pitch = Math.max(-90, Math.min(90, deg));
    this._applyView();
  }

  // Keyboard tilt (Ctrl+Alt+Up / Down): step towards looking down on the top (positive) or up at
  // the bottom (negative), up to a straight look at the cap. Stays where it is (no spring-back).
  tiltBy(deg) {
    if (!this._root || this._busy) return;
    const target = Math.max(-90, Math.min(90, (this._pitchTarget ?? this._pitch) + deg));
    this._pitchTarget = target;
    this._tween({pitch: target}, this._ms(300), Clutter.AnimationMode.EASE_OUT_CUBIC,
      () => { this._pitchTarget = null; });
  }

  // After a drag: spring back to the resting tilt (setting).
  releasePitch() {
    if (!this._root || this._busy) return;
    if (!this._settings.get_boolean('pitch-spring-back')) return;
    this._tween({pitch: this._transient ? 0 : this._settings.get_double('pitch-angle')}, this._ms(400),
      Clutter.AnimationMode.EASE_OUT_CUBIC);
  }

  // Remember zoom (and tilt when it does not spring back) for the next time (FR-19).
  _saveView() {
    if (!this._root || this._transition || this._transient || !this._settings.get_boolean('restore-view')) return;
    this._settings.set_double('saved-zoom', Math.max(0, Math.min(1, this._zoomTarget / this._geom.zoomMax)));
    if (!this._settings.get_boolean('pitch-spring-back'))
      this._settings.set_double('saved-pitch', this._pitch);
  }

  // Escape: go back to the workspace the cube was opened on and close.
  cancel() {
    if (!this._root || this._busy) return;
    if (this._sets) {                              // every monitor goes back to the workspace it had
      const fv = this._focusViewObj();
      for (const v of this._views) {
        const ws = this._enterSlotWs[v.slot];
        this._sets.setCurrent(v.slot, ws, {focus: v === fv});
        const j = this._faceIndexOfWs(v, ws), th = this._geom.theta, F = this._geom.F;
        const c = Math.round(-v.root.rotation_angle_y / th);
        let d = this._mod(j - c, F); if (d > F / 2) d -= F;
        if (v !== fv) v.root.ease({rotation_angle_y: -(c + d) * th, duration: this._ms(380), mode: Clutter.AnimationMode.EASE_OUT_CUBIC});
      }
      this._exitAfter = true;
      const j = this._faceIndexOfWs(fv, this._enterSlotWs[fv.slot]);
      if (this._mod(this.currentFace, this._geom.F) === j && this._target === null) { this._exitAfter = false; this.onFlat?.(); return; }
      this.rotateToFaceIndex(j);
      return;
    }
    if (this._mod(this.currentFace, this._geom.F) % this._geom.N === this._enterWs && this._target === null) {
      this.onFlat?.();
      return;
    }
    this._exitAfter = true;
    this.rotateToWorkspace(this._enterWs);
  }

  exit({animate = true} = {}) {
    if (!this._root || this._busy) return;
    this._saveView();
    let pending = 2;
    const done = () => { if (--pending === 0) { this._busy = false; this._teardown(); } };
    if (animate) {
      this._busy = true;
      // snap to nearest face and fly back to 1:1 at the same time
      const th = this._geom.theta;
      const target = Math.round(this.yaw / th) * th;
      const duration = this._ms(this._settings.get_int('animation-time'));
      this._tween({zoom: 0, pitch: 0}, duration, Clutter.AnimationMode.EASE_IN_OUT_CUBIC, done);
      if (this._sets) {                              // separate workspaces: every cube keeps its own nearest face
        for (const v of this._views) {
          if (v.root === this._root) continue;
          const c = Math.round(-v.root.rotation_angle_y / th);
          this._sets.setCurrent(v.slot, this._wsOfFace(v, this._mod(c, this._geom.F)), {focus: false});
          if (duration <= 0) v.root.rotation_angle_y = -c * th;
          else v.root.ease({rotation_angle_y: -c * th, duration, mode: Clutter.AnimationMode.EASE_IN_OUT_CUBIC});
        }
      } else if (this._independent) {                // the other cubes turn to the active workspace's face too
        const F = this._geom.F, act = this._mod(Math.round(this.yaw / th), F);
        for (const v of this._views) {
          if (v.root === this._root) continue;
          const c = Math.round(-v.root.rotation_angle_y / th);
          let d = this._mod(act - c, F);
          if (d > F / 2) d -= F;
          if (duration <= 0) v.root.rotation_angle_y = -(c + d) * th;
          else v.root.ease({rotation_angle_y: -(c + d) * th, duration, mode: Clutter.AnimationMode.EASE_IN_OUT_CUBIC});
        }
      }
      if (duration <= 0) { this.yaw = target; done(); }
      else this._root.ease({
        rotation_angle_y: -target, duration,
        mode: Clutter.AnimationMode.EASE_IN_OUT_CUBIC,
        onStopped: done,
      });
    } else { pending = 1; done(); }
  }

  destroy() {
    if (this._restoreId) GLib.source_remove(this._restoreId);   // drag.js: a window still to be put back
    this._restoreId = 0;
    if (this._root) {
      this._saveView();
      this._root.remove_all_transitions();
      this._stopViewTween();
      this._busy = false;
      this._teardown();
    }
  }

  // --- rotation ------------------------------------------------------------------------------

  get faceCount() { return this._geom.F; }

  get theta() { return this._geom.theta; }

  // face number (unbounded integer) nearest to the current or pending yaw
  get currentFace() { return this._target ?? Math.round(this.yaw / this._geom.theta); }

  _mod(n, m) { return ((n % m) + m) % m; }

  stopAnimation() {
    this._rotTl?.stop();
    this._rotTl = null;
    this._root?.remove_all_transitions();
    this._target = null;
    this._token++;
  }

  // Animate to an unbounded face number (endless rotation: the number may exceed 0..F-1).
  rotateToFaceNumber(k, {duration = 380, mode = Clutter.AnimationMode.EASE_OUT_CUBIC, onDone = null, paced = false} = {}) {
    if (!this._root) return;
    const token = ++this._token;
    this._rotTl?.stop();
    this._rotTl = null;
    this._root.remove_all_transitions();
    duration = this._ms(duration);
    const finished = () => {
      if (token !== this._token) return;
      this._target = null;
      this._updateChromeLive();                        // resting again: the real panels come back
      if (this._exitAfter) { this._exitAfter = false; this.onFlat?.(); }   // cancel: now close
      onDone?.();
    };
    this._target = k;
    if (duration <= 0) {
      this.yaw = k * this._geom.theta;
      finished();
      return;
    }
    if (paced) {
      const y0 = this.yaw, y1 = k * this._geom.theta;
      const tl = this._rotTl = this._paced(duration, mode, e => { this.yaw = y0 + (y1 - y0) * e; }, () => {
        if (this._rotTl === tl) this._rotTl = null;
        finished();
      });
      return;
    }
    this._root.ease({
      rotation_angle_y: -k * this._geom.theta, duration, mode,
      onStopped: finished,
    });
  }

  rotateBy(steps) { this.rotateToFaceNumber(this.currentFace + steps); }

  // Nearest unbounded face number that shows face index j (0..F-1)
  _unboundedFor(j, from = this.currentFace) {
    const F = this._geom.F;
    let d = this._mod(j - from, F);
    if (d > F / 2) d -= F;            // shortest way round; ties go forward
    return from + d;
  }

  rotateToFaceIndex(j, opts) { this.rotateToFaceNumber(this._unboundedFor(j), opts); }

  // Shortest rotation to a workspace (among the faces that show it).
  _faceNumberForWorkspace(w) {
    const {F} = this._geom;
    const from = this.currentFace;
    const fv = this._focusViewObj();
    let best = null;
    for (let j = 0; j < F; j++) {
      if (this._wsOfFace(fv, j) !== w) continue;
      const k = this._unboundedFor(j, from);
      if (best === null || Math.abs(k - from) < Math.abs(best - from)) best = k;
    }
    return best;
  }

  rotateToWorkspace(w) {
    const best = this._faceNumberForWorkspace(w);
    if (best !== null) this.rotateToFaceNumber(best);
  }

  // --- animated workspace switch -------------------------------------------------------------
  // GNOME has already switched; play the switch as a short cube flight: open at the old face,
  // move away, turn to the new face, come back to 1:1 and close. Settings are not touched.

  get transitioning() { return this._transition === true; }

  get flightMonitor() { return this._onlyMonitor; }       // the monitor whose cube is flying (workspace-switch flight)

  // `from` and `to` are workspace indexes; with separate workspaces per monitor `opts.monitor` is the
  // monitor index whose cube flies (only that monitor's cube is shown).
  playSwitch(from, to, done, opts = {}) {
    if (this._transition) {                      // another switch while turning: just retarget
      this._dones.push(done);
      this._playTo(to);
      return true;
    }
    if (this._root) return false;
    const snaps = this._snapshotChrome();          // the panels as they are before the switch
    this.enter({animate: false, monitor: opts.monitor});
    if (!this._root) return false;
    this._freezeChromeOn(from, snaps);
    this._transition = true;
    this._busy = true;
    this._dones = [done];
    const fromFace = this._sets ? this._faceIndexOfWs(this._focusViewObj(), from) : from;
    this.yaw = Math.max(0, fromFace) * this._geom.theta;
    const T = this._ms(this._settings.get_int('switch-time'));
    const depth = this._settings.get_double('switch-zoom') * this._geom.zoomMax;
    this._zoomPending = true;
    this._tween({zoom: depth}, T * 0.4, Clutter.AnimationMode.EASE_OUT_QUAD, () =>
      this._tween({zoom: 0}, T * 0.6, Clutter.AnimationMode.EASE_IN_OUT_CUBIC, () => {
        this._zoomPending = false;
        this._checkTransitionEnd();
      }, {paced: true}), {paced: true});
    this._playTo(to);
    return true;
  }

  _playTo(to) {
    const k = this._faceNumberForWorkspace(to);
    this._rotPending = true;
    const T = this._settings.get_int('switch-time');
    this.rotateToFaceNumber(k ?? this.currentFace, {
      duration: this._ms(T), mode: Clutter.AnimationMode.EASE_IN_OUT_CUBIC, paced: true,
      onDone: () => { this._rotPending = false; this._checkTransitionEnd(); },
    });
  }

  _checkTransitionEnd() {
    if (!this._root || this._rotPending || this._zoomPending) return;
    this._busy = false;
    this._teardown();
  }

  // Release after a drag: coast a little with the release velocity, then snap to a face.
  flingTo(yawNow, velocityDegPerSec) {
    const th = this._geom.theta;
    const nearest = Math.round(yawNow / th);
    let k = Math.round((yawNow + velocityDegPerSec * 0.25) / th);
    k = Math.max(nearest - 2, Math.min(nearest + 2, k));
    const dist = Math.abs(k * th - yawNow);
    this.rotateToFaceNumber(k, {duration: Math.min(900, 280 + dist * 4)});
  }

  // --- independent cubes: the focus cube is the one that drives the workspace -------------------

  get independent() { return this._independent === true; }

  _onYaw() {
    this._syncRoots();
    this._sortFaces();
    this._updateChromeLive();
    const k = Math.round(this.yaw / this._geom.theta);
    if (k !== this._nearest) {                     // FR-12: sync as soon as the nearest face changes
      this._nearest = k;
      this._updatePickable();
      this._updateChromeLive();
      this._syncWorkspace();
    }
  }

  _syncWorkspace() {
    if (this._transition) return;                  // the workspace has already switched
    if (this._sets) {                              // the focus cube's face is its monitor's current workspace
      const v = this._focusViewObj();
      const ws = this._wsOfFace(v, this._mod(this._nearest, this._geom.F));
      if (ws === this._sets.current(v.slot) && this._sets.focusSlot === v.slot) return;
      this._syncing = true;
      try { this._sets.setCurrent(v.slot, ws); } finally { this._syncing = false; }
      this._reshow();
      return;
    }
    const wm = global.workspace_manager;
    const w = this._mod(this._nearest, this._geom.F) % this._geom.N;
    if (w === wm.get_active_workspace_index()) return;
    this._syncing = true;
    try { wm.get_workspace_by_index(w).activate(global.get_current_time()); }
    finally { this._syncing = false; }
    this._reshow();
  }

  _onWorkspaceSwitched(to) {
    this._reshow();
    if (!this._switchReshowId) {
      this._switchReshowId = GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
        this._switchReshowId = 0;
        if (this._root) this._reshow();
        return GLib.SOURCE_REMOVE;
      });
    }
    if (this._syncing || this._transition) return;
    if (this._sets) {                              // switched from outside: that monitor's cube follows
      const v = this._views.find(v => v.slot === this._sets.owner(to));
      const j = v ? this._faceIndexOfWs(v, to) : -1;
      if (!v || j < 0) return;
      this.focusView(v);
      if (this._mod(this.currentFace, this._geom.F) !== j) this.rotateToFaceIndex(j);
      return;
    }
    const w = this._mod(this._nearest, this._geom.F) % this._geom.N;
    if (to !== w) this.rotateToWorkspace(to);       // switched from outside (Super+n, panel, ...)
  }

  // --- workspace count changes (dynamic workspaces, FR-14) ---------------------------------------

  _queueRebuild() {
    if (this._rebuildId) return;
    this._rebuildId = GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
      this._rebuildId = 0;
      if (!this._root) return GLib.SOURCE_REMOVE;
      if (this._sets) { this.exit({animate: false}); return GLib.SOURCE_REMOVE; }   // the sets restart: close the cube
      if (global.workspace_manager.get_n_workspaces() !== this._geom.N) this._rebuild();
      else for (const e of this._moved) this._layoutWindow(e.actor);   // indices shifted, count did not
      return GLib.SOURCE_REMOVE;
    });
  }

  // Number of workspaces changed: rebuild the prism and keep the current workspace in front.
  _rebuild() {
    this.stopAnimation();
    const oldTheta = this._geom.theta;
    const oldYaw = this.yaw;
    const wm = global.workspace_manager;
    const front = wm.get_active_workspace_index();
    for (const e of this._moved) {
      for (const c of e.clones) c.destroy();
      e.clones = []; e.face = null;
      e.actor.get_parent()?.remove_child(e.actor);
    }
    for (const f of this._faces) f.actor.destroy();
    this._faces = [];
    this._geom = this._computeGeometry(this._leadMon);
    const {F, theta} = this._geom;
    for (const v of this._views) {
      v.geom = v.root === this._root ? this._geom : this._computeGeometry(v.mon);
      v.faces = [];
      v.zoomScale = v.geom.zoomMax / this._geom.zoomMax;
      v.root.pivot_point_z = v.tilt.pivot_point_z = -v.geom.apothem;
      this._applyShear(v);
    }
    this._zoom = this._zoomTarget = Math.min(this._zoom, this._geom.zoomMax);
    this._buildFaces();
    this._buildDecor();
    // same workspace in front, on the face number nearest to where we were looking
    const approx = oldYaw / theta;
    const k = front + F * Math.round((approx - front) / F);
    this.yaw = k * theta;
    this._syncRoots(true);
    this._nearest = k;
    this._applyView();
    this._sortFaces();
    this._updatePickable();
    this._updateChromeLive();
    this._reshow();
  }

  _teardown() {
    this._chromeFrozen = false;                    // the still panels of a flight go with the faces
    this._dragging = false;
    this.stopAnimation();
    this._stopViewTween();
    this._grabEnd();
    this._disconnectAll();
    this._releaseWindows();
    this._releaseChrome();
    for (const v of this._views) v.host.destroy();
    this._views = [];
    this._host = null;
    this._root = null; this._faces = []; this._moved = []; this._winByActor = new Map();
    this._transition = false;
    this._transient = false;
    this.onClosed?.();
    const dones = this._dones ?? [];
    this._dones = [];
    for (const f of dones) f();                    // tell GNOME its workspace switch is complete
  }

  // timers, signal handlers and the overrides installed by enter()
  _disconnectAll() {
    for (const id of [this._rebuildId, this._reshowId, this._switchReshowId]) if (id) GLib.source_remove(id);
    this._rebuildId = this._reshowId = this._switchReshowId = 0;
    for (const id of this._laterIds ?? []) global.compositor.get_laters().remove(id);
    this._laterIds = new Set();
    if (this._warmId) global.stage.disconnect(this._warmId);
    this._warmId = 0; this._capsWarm = false; this._warmCbs = [];
    for (const v of this._views) if (v.notifyId) { v.root.disconnect(v.notifyId); v.notifyId = 0; }
    for (const id of this._wmIds ?? []) global.window_manager.disconnect(id);
    for (const id of this._wsIds ?? []) global.workspace_manager.disconnect(id);
    for (const id of this._grabIds ?? []) global.display.disconnect(id);
    this._wmIds = this._wsIds = this._grabIds = null;
    for (const id of this._decorIds ?? []) this._settings.disconnect(id);
    this._decorIds = null;
    if (this._origShouldAnimate) Main.wm._shouldAnimate = this._origShouldAnimate;
    this._origShouldAnimate = null;
    if (this._origTileOpen) TilePreview.prototype.open = this._origTileOpen;
    this._origTileOpen = null;
  }
}
