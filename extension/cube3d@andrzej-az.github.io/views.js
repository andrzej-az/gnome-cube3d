// SPDX-License-Identifier: GPL-2.0-or-later
// One cube per monitor: geometry, views, shear, yaw of each cube, focus cube. Mixed into CubeScene by boot.js.
import Clutter from 'gi://Clutter';
import Graphene from 'gi://Graphene';
import Shell from 'gi://Shell';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const norm = a => ((a % 360) + 540) % 360 - 180;   // -> (-180, 180]

export const ViewsMixin = {
  get roots() { return this._views.map(v => v.root); },

  get catchers() { return this._views.map(v => v.catcher); },

  catcherAt(x, y) { return (this._views.find(v => this._inMonitor(v.mon, x, y)) ?? this._views[0]).catcher; },

  // all cubes turn together: the first one (primary monitor) leads, the others follow
  _syncRoots(force = false) {
    const a = this._root.rotation_angle_y, th = this._geom.theta;
    const f = this._offsetFactor();
    // independent cubes keep their own angle, except at opening and during a workspace-switch flight
    const copy = (force || !this._independent || this._transition) && !this._sets;
    let changed = false;
    for (const v of this._views) {
      if (v.root !== this._root && copy) {
        const r = a - v.offset * f * th;
        if (v.root.rotation_angle_y !== r) v.root.rotation_angle_y = r;
      }
      const front = this._frontOf(v);
      if (front !== v._front) { v._front = front; changed = true; }
    }
    if (changed && this._faces.length) { this._sortFaces(); this._updatePickable(); this._updateChromeLive(); }
  },

  // panorama offsets unfold with the zoom: at 1:1 every monitor shows the active workspace
  _offsetFactor() {
    const t = Math.max(0, Math.min(1, this._zoom / (0.3 * this._geom.zoomMax)));
    return t * t * (3 - 2 * t);
  },

  // yaw of one cube in degrees and the face in front of it
  _viewYaw(v) {
    if (this._independent && !this._transition && v.root !== this._root) return -v.root.rotation_angle_y;
    return this.yaw + v.offset * this._offsetFactor() * this._geom.theta;
  },

  _frontOf(v) { return this._mod(Math.round(this._viewYaw(v) / this._geom.theta), this._geom.F); },

  // --- separate workspaces per monitor (sets.js): a cube shows the workspaces its monitor owns ---
  // Without sets face j shows workspace j % N on every monitor. With sets, view.wsList holds the
  // real workspace indexes of the monitor and face j shows wsList[j % N].
  _wsOfFace(view, j) { return view.wsList ? view.wsList[j % view.wsList.length] : j % this._geom.N; },

  _faceIndexOfWs(view, ws) { return view.wsList ? view.wsList.indexOf(ws) : ws; },

  _activeWsOf(view) { return this._sets ? this._sets.current(view.slot) : global.workspace_manager.get_active_workspace_index(); },

  _focusViewObj() { return this._views.find(v => v.root === this._root); },

  // every cube starts on its own current workspace with sets, on the active one otherwise
  _setInitialYaws(active) {
    const th = this._geom.theta;
    if (!this._sets) { this.yaw = active * th; return; }
    for (const v of this._views) v.root.rotation_angle_y = -Math.max(0, this._faceIndexOfWs(v, this._activeWsOf(v))) * th;
    this._syncRoots();
  },

  // The stage perspective is centred on the whole stage, not on the cube's monitor: a shear in a
  // wrapper actor moves the vanishing point to the monitor centre (M6-0):
  // x' = x - (Mx - Cx) * z / d, same for y (affine, so a plain matrix does it)
  _applyShear(view) {
    const {mon, cameraDistance: d} = view.geom;
    const st = global.stage;
    const a = -((mon.x + mon.width / 2) - st.width / 2) / d;
    const b = -((mon.y + mon.height / 2) - st.height / 2) / d;
    if (Math.abs(a) < 1e-6 && Math.abs(b) < 1e-6) { view.host.set_transform(null); return; }
    const m = new Graphene.Matrix();
    m.init_from_float([1, 0, 0, 0,  0, 1, 0, 0,  a, b, 1, 0,  0, 0, 0, 1]);
    view.host.set_transform(m);
  },

  // Prism geometry of one monitor for the current workspace count. F faces; fewer than 3
  // workspaces get virtual duplicate faces (FR-2).
  _computeGeometry(mon) {
    const N = this._sets ? this._sets.owned(0).length : global.workspace_manager.get_n_workspaces();
    const F = N >= 3 ? N : 4;
    const theta = 360 / F;
    const apothem = mon.width / (2 * Math.tan(Math.PI / F));
    // Zoom range: 0 = front face 1:1, max = the whole prism fits in the monitor with a margin.
    const fovy = global.stage.perspective.fovy * Math.PI / 180;
    const D = global.stage.height / (2 * Math.tan(fovy / 2));   // camera distance to the z = 0 plane (the stage's)
    const circumR = mon.width / (2 * Math.sin(Math.PI / F));
    const sFit = Math.min(1, 0.78 * mon.width / (2 * circumR));      // headroom for the 25 degree resting tilt
    return {F, N, theta, apothem, mon, zoomMax: D * (1 / sFit - 1), cameraDistance: D};
  },

  _mk(geom, name) {
    const {mon, apothem} = geom;
    const stage = global.stage;
    const a = new Clutter.Actor({name, width: stage.width, height: stage.height});
    a.set_pivot_point((mon.x + mon.width / 2) / stage.width, (mon.y + mon.height / 2) / stage.height);
    a.pivot_point_z = -apothem;                      // rotation axis = cube centre
    return a;
  },

  // The monitors that get a cube: the primary one first, the rest in the order of the monitor list.
  _pickViewMonitors() {
    const lm = Main.layoutManager;
    if (this._onlyMonitor !== undefined) {
      const m = lm.monitors[this._onlyMonitor];
      if (m) return [m];
    }
    const mode = this._settings.get_string('cube-monitors');
    if (mode === 'pointer') {
      const [x, y] = global.get_pointer();
      const m = lm.monitors.find(m => this._inMonitor(m, x, y));
      if (m) return [m];
    }
    if (mode === 'all' && this._spanning)
      return [lm.primaryMonitor, ...lm.monitors.filter(m => m !== lm.primaryMonitor)];
    return [lm.primaryMonitor];
  },

  // One cube (host + root) per monitor that takes part; the lead monitor's leads.
  _makeViews() {
    const lm = Main.layoutManager;
    const mons = this._viewMons;
    // Panorama: a monitor shows the face that many steps along the row from the primary monitor's
    // (right of it = the next face), in the order of the monitors' x positions.
    const row = [...mons].sort((a, b) => a.x - b.x);
    const panorama = mons.length > 1 && this._settings.get_string('cube-mode') === 'panorama';
    this._views = mons.map(mon => {
      const geom = mon === this._leadMon ? this._geom : this._computeGeometry(mon);
      const root = this._mk(geom, 'cube3d-root');
      // The root is not reactive: a stage-sized root of one cube would sit over the other monitor's
      // cube and take its clicks (found in panorama mode). Empty space around the cube is caught
      // by a flat actor that covers this monitor only (see `catcher` below).
      root.reactive = false;
      const host = new Clutter.Actor({name: 'cube3d-host', width: global.stage.width, height: global.stage.height});
      // host (shear) > tilt (zoom and pitch about the screen's x axis) > root (yaw about the cube's axis).
      // The tilt has to be outside the yaw: on one actor it turned with the cube, so on every
      // workspace but the first it rolled the cube sideways instead of tipping it.
      const tilt = this._mk(geom, 'cube3d-tilt');
      const offset = panorama ? row.indexOf(mon) - row.indexOf(this._leadMon) : 0;
      const view = {index: mon.index, mon, geom, host, tilt, root, faces: [], offset, zoomScale: geom.zoomMax / this._geom.zoomMax};
      if (this._sets) { view.slot = this._sets.slotOfMonitor(mon.index); view.wsList = this._sets.owned(view.slot); }
      this._applyShear(view);
      const catcher = new Clutter.Actor({name: 'cube3d-catcher', x: mon.x, y: mon.y, width: mon.width, height: mon.height, reactive: true});
      view.catcher = catcher;
      host.add_child(catcher);
      host.add_child(tilt);
      tilt.add_child(root);
      // window_group lives inside uiGroup, not directly on the stage
      global.window_group.get_parent().insert_child_above(host, global.window_group);
      return view;
    });
    const lead = (this._sets && this._views.find(v => v.slot === this._sets.focusSlot)) || this._views[0];
    this._root = lead.root;
    this._host = lead.host;
  },

  _inMonitor(mon, x, y) { return x >= mon.x && x < mon.x + mon.width && y >= mon.y && y < mon.y + mon.height; },

  containsPoint(x, y) { return this._views.some(v => this._inMonitor(v.mon, x, y)); },

  // size of the cube monitor under a stage point (the primary one when outside)
  monitorAt(x, y) { return (this._views.find(v => this._inMonitor(v.mon, x, y)) ?? this._views[0]).mon; },

  _onViewYaw(v) {
    if (v.root === this._root) { this._onYaw(); return; }
    this._sortFaces();                               // another cube turning (independent mode)
    this._syncRoots();
    this._updatePickable();
    this._updateChromeLive();
  },

  viewAt(x, y) { return this._views.find(v => this._inMonitor(v.mon, x, y)) ?? this._views[0]; },

  // Make a cube the focus cube: its front face is the active workspace and the rotation functions
  // (yaw, currentFace, rotateBy, ...) act on it. The cube that was turning keeps going on its own.
  focusView(v) {
    if (!this._independent || !v || v.root === this._root) return;
    this._token++;                                   // an unfinished turn of the old focus cube has no callback any more
    this._target = null;
    this._root = v.root;
    this._host = v.host;
    this._nearest = Math.round(this.yaw / this._geom.theta);
    this._syncWorkspace();
    this._sortFaces();
    this._updatePickable();
    this._updateChromeLive();
  },

  focusViewAtPointer() {
    const [x, y] = global.get_pointer();
    this.focusView(this.viewAt(x, y));
  },

  // a face the user can use directly: in front of its own cube and on the active workspace
  isLiveFace(f) {
    return f.index === this._frontOf(f.view) && f.ws === (this._sets ? this._activeWsOf(f.view)
      : this._mod(this._nearest, this._geom.F) % this._geom.N);
  },

  // Painter's algorithm: far faces first; faces turned away are hidden (no depth buffer).
  _sortFaces() {
    const {theta} = this._geom;
    for (const v of this._views) {
      const yaw = this._viewYaw(v);
      const order = v.faces.map(f => {
        const rel = norm(f.index * theta - yaw);
        // Faces turned away are made invisible with opacity, not with visible = false: an unmapped
        // face would leave the clones of its windows (sticky windows, virtual faces) without a valid
        // paint volume, which Clutter reports as criticals.
        const shown = Math.abs(rel) < 90;
        f.actor.opacity = shown ? 255 : 0;
        Shell.util_set_hidden_from_pick(f.actor, !shown);
        return {f, d: Math.abs(rel)};
      }).sort((a, b) => b.d - a.d);
      for (const {f} of order) v.root.set_child_above_sibling(f.actor, null);
    }
  },
};
