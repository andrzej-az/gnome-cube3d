// SPDX-License-Identifier: GPL-2.0-or-later
// Windows and chrome on the faces: adoption, placement, clones, picking, the live panel. Mixed into CubeScene by boot.js.
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Graphene from 'gi://Graphene';
import Meta from 'gi://Meta';
import Mtk from 'gi://Mtk';
import Shell from 'gi://Shell';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

export const WindowsMixin = {
  _viewFor(w) { return this._views.find(v => v.index === w.get_monitor()); },

  // Create the face containers (wallpaper and panel clones) and place every window.
  _buildFaces() {
    const {F, N, theta} = this._geom;
    const bgSrc = Main.layoutManager._backgroundGroup;
    for (const view of this._views) for (let j = 0; j < F; j++) {
      const {mon} = view;
      const face = this._mk(view.geom, `cube3d-face-${j}`);
      face.rotation_angle_y = j * theta;
      face.set_clip(mon.x, mon.y, mon.width, mon.height);     // never show the other monitors' area
      view.root.add_child(face);
      const bg = new Clutter.Clone({source: bgSrc});
      bg.set_position(bgSrc.x, bgSrc.y);
      bg.reactive = true;                            // empty face area: drag / click target
      face.add_child(bg);
      // Mutter lowers every window actor to the bottom of its own parent whenever the stacking
      // changes. Windows therefore get a layer of their own, above the wallpaper clone and below
      // the panel clones, so that "bottom" still means "above the wallpaper".
      const layer = new Clutter.Actor({name: `cube3d-layer-${j}`});
      face.add_child(layer);
      const rec = {actor: face, layer, ws: this._wsOfFace(view, j), index: j, view, windows: [], chromeClones: []};
      view.faces.push(rec);
      this._faces.push(rec);
    }
    for (const src of this._chrome) this._addChromeClones(src);
    for (const actor of global.get_window_actors()) {   // bottom -> top
      if (this._winByActor.has(actor)) this._layoutWindow(actor); else this._adopt(actor);
    }
  },

  _addChromeClones(src) {
    const [x0, y0] = src.get_transformed_position();
    const view = this._views.find(v => this._inMonitor(v.mon, x0 + src.width / 2, y0 + src.height / 2));
    for (const f of this._faces) {
      if (f.view !== view) continue;
      const c = new Clutter.Clone({source: src});
      const [x, y] = src.get_transformed_position();
      c.set_position(x, y);
      f.actor.add_child(c);
      f.chromeClones.push(c);
    }
  },

  // Pointer events on Wayland windows never reach Clutter's captured-event (Mutter hands them
  // straight to the client), so a click on a window of a side face could not be observed. Windows
  // of every face except the front one are therefore hidden from picking: the click lands on the
  // face, the input layer finds the window under the pointer and activates it (FR-26). The front
  // face keeps live windows.
  _updatePickable() {
    // live = the face in front of its own cube AND on the active workspace; windows of any other
    // front face (the next monitor's workspace in panorama mode) are second-class, like side faces
    const activeWsGlobal = this._mod(this._nearest, this._geom.F) % this._geom.N;
    for (const v of this._views) {
      const front = this._frontOf(v);
      const activeWs = this._sets ? this._activeWsOf(v) : activeWsGlobal;
      for (const f of v.faces)
        for (const a of f.windows) Shell.util_set_hidden_from_pick(a, !(f.index === front && f.ws === activeWs));
    }
  },

  // Mutter hides windows of the non-active workspace after every switch (M0): show them again.
  _reshow() {
    for (const m of this._moved)
      if (m.actor.get_parent() && !m.actor.visible && !m.actor.meta_window?.minimized) m.actor.show();
    for (const m of this._moved) if (m.actor.meta_window?.is_on_all_workspaces()) this._layoutWindow(m.actor, false);
  },

  _reshowSoon() {
    if (this._reshowId) return;
    this._reshowId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 60, () => {
      this._reshowId = 0;
      if (this._root) this._reshow();
      return GLib.SOURCE_REMOVE;
    });
  },

  // --- live chrome at 1:1 ------------------------------------------------------------------------

  // When the front face is exactly flat-on (zoom 0, aligned) the real panels are drawn and picked
  // again, at the very pixels where the clones were (M1 invariant), so they can be clicked.
  // The real panels (stock, dash-to-panel) are clickable whenever the cube is still: open and resting
  // on a face, nothing animating, no drag. They are then drawn on the front face itself, exactly where
  // their copies were (the real actor gets the face's 3D transformation, and the 3D pick sends clicks to
  // it), and the copies on the front face are hidden; the other faces keep theirs. While the cube moves
  // (and during a workspace-switch flight) only the copies are used and the real panels are hidden.
  _cubeStill() {
    if (this._chromeFrozen || this._busy || this._transition || this._dragging) return false;
    if (this._viewTween || this._rotTl || (this._target !== null && this._target !== undefined)) return false;
    if (this._root.get_transition('rotation-angle-y')) return false;
    return Math.abs(this.yaw - this._nearest * this._geom.theta) < 0.05;
  },

  _updateChromeLive() {
    if (!this._root) return;
    const live = this._cubeStill();
    if (live === this._chromeLive) return;
    this._chromeLive = live;
    for (const f of this._faces) {
      const front = this._frontOf(f.view);
      for (const c of f.chromeClones) c.visible = !(live && f.index === front);
    }
    if (live) this._holdStruts();
    this._chromeFlat();
    let placed = false;
    for (const {a, opacity} of this._chromeState) {
      const clone = live ? this._frontCloneOf(a) : null;
      if (clone && this._putOnFace(a, clone)) {
        a.opacity = opacity;
        Shell.util_set_hidden_from_pick(a, false);
        placed = true;
      } else {
        a.opacity = 0;
        Shell.util_set_hidden_from_pick(a, true);
        if (clone) clone.visible = true;            // could not be placed: keep the copy
      }
    }
    if (placed) this._popupsOnFace();                // menus, previews, tooltips: on the face as well
    if (!live) this._releaseStruts();
  },

  // the copy of chrome actor a on the front face of its cube
  _frontCloneOf(a) {
    for (const v of this._views) {
      const f = v.faces[this._frontOf(v)];
      const c = f?.chromeClones.find(c => c.source === a);
      if (c) return c;
    }
    return null;
  },

  // Matrix from an actor's local coordinates to the stage (before the stage's projection), in
  // Graphene's order (the actor's own transformation first).
  _toStage(actor) {
    let m = new Graphene.Matrix().init_identity();
    for (let x = actor; x && !(x instanceof Clutter.Stage); x = x.get_parent())
      m = m.multiply(x.get_transform());            // includes the allocation offset
    return m;
  },

  // Give chrome actor a the transformation that draws it where clone is drawn. The transformation goes
  // on a's outermost container in GNOME's UI layer (a itself for the stock panel; dash-to-panel's own
  // container clips its panel, and the clip has to move along). get_transform() includes the allocation
  // offset, a custom transformation does not (Clutter adds the offset after it), hence 'back'.
  _putOnFace(a, clone) {
    const ui = Main.layoutManager.uiGroup;
    let top = a;
    while (top.get_parent() && top.get_parent() !== ui) top = top.get_parent();
    if (top.get_parent() !== ui) return false;
    // a's coordinates -> top's coordinates (without top's own transformation)
    let rel = new Graphene.Matrix().init_identity();
    for (let x = a; x !== top; x = x.get_parent()) rel = rel.multiply(x.get_transform());
    const [ok1, relInv] = rel.inverse();
    const [ok2, uiInv] = this._toStage(ui).inverse();
    if (!ok1 || !ok2) return false;
    const box = top.get_allocation_box();
    const back = new Graphene.Matrix().init_translate(new Graphene.Point3D({x: -box.x1, y: -box.y1, z: 0}));
    const pb = top.get_allocation_box();              // around the pivot point, as for popups (popups.js)
    const px = top.pivot_point.x * (pb.x2 - pb.x1), py = top.pivot_point.y * (pb.y2 - pb.y1);
    const pivot = new Graphene.Matrix().init_translate(new Graphene.Point3D({x: px, y: py, z: 0}));
    const unpivot = new Graphene.Matrix().init_translate(new Graphene.Point3D({x: -px, y: -py, z: 0}));
    const M = pivot.multiply(relInv).multiply(this._toStage(clone)).multiply(uiInv).multiply(back).multiply(unpivot);
    if (!M.to_float().every(Number.isFinite)) return false;     // the face is not laid out yet: keep the copy
    const flat = top.get_transform();                           // its usual place, for the flat answers (popups.js)
    top.set_transform(M);
    this._chromeMoved ??= new Set();
    this._chromeMoved.add(top);
    this._faceAdd(top, () => flat);
    return true;
  },

  // every container put on a face goes back to its own place
  _chromeFlat() {
    this._faceClear();                               // panels and popups (popups.js)
    this._chromeMoved = new Set();
  },

  // GNOME computes the space panels reserve (struts) from their on-screen position, which is the
  // face's while a panel is on it: hold the calculation until the panels are back (_releaseStruts).
  _holdStruts() {
    const lm = Main.layoutManager;
    if (this._origUpdateRegions) return;
    this._origUpdateRegions = lm._updateRegions;
    this._ownUpdateRegions = Object.hasOwn(lm, '_updateRegions');
    if (lm._updateRegionIdle) {                       // an update already queued would see the panels on the face
      global.compositor.get_laters().remove(lm._updateRegionIdle);
      delete lm._updateRegionIdle;
      lm._mwStrutsPending = true;
    }
    lm._updateRegions = function () {
      if (this._updateRegionIdle) { global.compositor.get_laters().remove(this._updateRegionIdle); delete this._updateRegionIdle; }
      lm._mwStrutsPending = true;                     // done once the panels are back
    };
  },

  _releaseStruts() {
    const lm = Main.layoutManager;
    if (!this._origUpdateRegions) return;
    if (this._ownUpdateRegions) lm._updateRegions = this._origUpdateRegions;
    else delete lm._updateRegions;
    this._origUpdateRegions = null;
    if (lm._mwStrutsPending) { lm._mwStrutsPending = false; lm._updateRegions(); }   // now, with the panels flat
  },

  // --- internals -----------------------------------------------------------------------------

  // --- windows -------------------------------------------------------------------------------

  // Start managing a window actor: remember where it came from, follow its life, place it.
  _adopt(actor) {
    if (!this._root || !actor || this._winByActor.has(actor)) return;
    const w = actor.meta_window;
    if (!w || !this._onCubeMonitor(w)) return;      // windows of other monitors stay flat and live
    const e = {actor, parent: actor.get_parent(), wasVisible: actor.visible, clones: [], face: null, ids: []};
    this._winByActor.set(actor, e);
    this._moved.push(e);
    e.ids.push([actor, actor.connect('destroy', () => this._forget(actor))]);
    e.ids.push([w, w.connect('workspace-changed', () => this._layoutWindow(actor))]);
    try { e.ids.push([w, w.connect('notify::on-all-workspaces', () => this._layoutWindow(actor))]); } catch (_e) { /* property missing */ }
    // clones (sticky, virtual faces, other monitors) follow the real window
    e.ids.push([w, w.connect('position-changed', () => this._makeClones(actor))]);
    e.ids.push([w, w.connect('size-changed', () => this._makeClones(actor))]);
    // Mutter hides the windows of a workspace that stops being active; on the cube every workspace is
    // on show. GNOME 51 hides them a frame after the switch (after _onWorkspaceSwitched re-showed
    // them), which left the old face empty during a flight: show such a window again before the frame.
    e.ids.push([actor, actor.connect('notify::visible', () => this._keepShown(actor))]);
    this._layoutWindow(actor);
  },

  _keepShown(actor) {
    if (actor.visible || !this._root || this._releasing || actor.meta_window?.minimized) return;
    this._laterIds ??= new Set();
    const id = global.compositor.get_laters().add(Meta.LaterType.BEFORE_REDRAW, () => {
      this._laterIds.delete(id);
      const w = actor.meta_window;
      if (this._root && !this._releasing && this._winByActor.has(actor) && actor.get_parent() && w && !w.minimized && !actor.visible)
        actor.show();
      return GLib.SOURCE_REMOVE;
    });
    this._laterIds.add(id);
  },

  _onCubeMonitor(w) { return !!this._viewFor(w); },

  // A window left the cube's monitor: give the actor back to GNOME, flat and live.
  _release(actor) {
    const e = this._winByActor.get(actor);
    if (!e) return;
    this._forget(actor);
    Shell.util_set_hidden_from_pick(actor, false);
    actor.get_parent()?.remove_child(actor);
    (e.parent ?? global.window_group).add_child(actor);
    const w = actor.meta_window;
    actor.visible = !!w && !w.minimized;
  },

  // A window entered a monitor: it belongs to that monitor's cube, or to none (then it stays flat
  // and live, as GNOME shows it).
  _windowEnteredMonitor(win) {
    if (!this._root) return;
    const actor = win.get_compositor_private();
    if (!actor) return;
    if (this._viewFor(win)) {
      if (this._winByActor.has(actor)) this._layoutWindow(actor); else this._adopt(actor);
    } else if (this._winByActor.has(actor)) this._release(actor);
  },

  _forget(actor) {
    const e = this._winByActor.get(actor);
    if (!e) return;
    for (const c of e.clones) c.destroy();
    if (e.face) e.face.windows = e.face.windows.filter(a => a !== actor);
    for (const [o, id] of e.ids) { try { o.disconnect(id); } catch (_e) { /* gone */ } }
    this._winByActor.delete(actor);
    this._moved = this._moved.filter(m => m !== e);
  },

  // Put the real actor on the face of its workspace (sticky: the active one) and clones on every
  // other face that should show it. Safe to call again after any change.
  _layoutWindow(actor, requeue = true) {
    const e = this._winByActor.get(actor);
    if (!e || !this._root) return;
    const w = actor.meta_window;
    for (const c of e.clones) c.destroy();
    e.clones = [];
    if (!w) return;
    const view = this._viewFor(w);
    if (!view) return;
    const managed = this._sets?.workspaceOf(w);       // separate workspaces: the workspace the window should be on
    const sticky = managed === undefined && w.is_on_all_workspaces();
    const wsIdx = managed !== undefined ? managed
      : sticky ? this._activeWsOf(view) : w.get_workspace()?.index();
    if (wsIdx === undefined || wsIdx === null) return;
    const fi = this._faceIndexOfWs(view, wsIdx);
    const real = fi >= 0 ? view.faces[fi] : null;     // the primary face of a workspace
    if (!real) return;

    if (e.face !== real || actor.get_parent() !== real.layer) {
      if (e.face) e.face.windows = e.face.windows.filter(a => a !== actor);
      actor.get_parent()?.remove_child(actor);
      real.layer.add_child(actor);
      real.windows.push(actor);
      e.face = real;
      Shell.util_set_hidden_from_pick(actor, real.index !== this._mod(this._nearest ?? 0, this._geom.F));
    }
    if (!w.minimized) actor.show();                    // Mutter hides other-workspace windows (M0)
    if (requeue) this._reshowSoon();                   // ... and does so after our handler ran

    this._makeClones(actor);
  },

  // Clones of a window: on the other faces that show it (sticky: all, virtual duplicate faces) and,
  // when the window reaches into another monitor, on that monitor's cube (its faces clip it).
  _makeClones(actor) {
    const e = this._winByActor.get(actor);
    const w = actor.meta_window;
    if (!e || !w || !e.face) return;
    for (const c of e.clones) c.destroy();
    e.clones = [];
    if (w.minimized) return;
    const sticky = this._sets?.workspaceOf(w) === undefined && w.is_on_all_workspaces();
    const wsIdx = e.face.ws;
    for (const f of this._faces) {
      if (f === e.face) continue;
      if (!sticky && f.ws !== wsIdx) continue;          // non-sticky: only duplicate virtual faces
      if (f.view !== e.face.view) {                     // another monitor: only where the window reaches
        const m = f.view.mon;
        if (actor.x + actor.width <= m.x || actor.x >= m.x + m.width ||
            actor.y + actor.height <= m.y || actor.y >= m.y + m.height) continue;
      }
      const c = new Clutter.Clone({source: actor});
      c.set_position(actor.x, actor.y);
      f.layer.add_child(c);
      e.clones.push(c);
    }
  },

  // Chrome that reserves screen space (stock panel, dash-to-panel, docks). Notifications and
  // other floating chrome stay flat and live.
  // Still pictures of the panels as they are now (before a workspace-switch flight starts): the face
  // of the old workspace shows them during the flight, so that panels which follow the workspace
  // (dash-to-panel's window list) do not change on it when the workspace switches under the cube.
  _snapshotChrome() {
    const out = [];
    for (const d of Main.layoutManager._trackedActors ?? []) {
      const a = d.actor;
      if (!(d.affectsStruts && a.visible && a.mapped && a.get_parent())) continue;
      const [x, y] = a.get_transformed_position();
      const [w, h] = a.get_transformed_size();
      if (w < 1 || h < 1) continue;
      const rect = new Mtk.Rectangle({x: Math.round(x), y: Math.round(y), width: Math.round(w), height: Math.round(h)});
      const scale = global.display.get_monitor_scale(global.display.get_monitor_index_for_rect(rect));
      try {                                         // what the stage shows there now: the panel (and what is behind it)
        const content = global.stage.paint_to_content(rect, scale, null, Clutter.PaintFlag.NO_CURSORS);
        out.push({src: a, w: rect.width, h: rect.height, content});
      } catch (e) { logError(e, 'cube3d chrome snapshot'); }
    }
    return out;
  },

  // Put the still pictures on the face of workspace ws of every cube, in place of the live copies;
  // the real panels stay hidden for the rest of the flight.
  _freezeChromeOn(ws, snaps) {
    if (!snaps.length) return;
    for (const v of this._views) {
      const fi = this._sets ? this._faceIndexOfWs(v, ws) : ws;
      const f = fi >= 0 ? v.faces[fi] : null;
      if (!f) continue;
      f.chromeClones = f.chromeClones.map(c => {
        const s = snaps.find(s => s.src === c.source);
        if (!s) return c;
        const still = new Clutter.Actor({content: s.content, x: c.x, y: c.y, width: s.w, height: s.h});
        f.actor.insert_child_above(still, c);
        c.destroy();
        return still;
      });
    }
    this._chromeFrozen = true;
    this._chromeLive = undefined;
    this._updateChromeLive();
  },

  _collectChrome() {
    const out = [];
    for (const d of Main.layoutManager._trackedActors ?? []) {
      const a = d.actor;
      if (!(d.affectsStruts && a.visible && a.mapped && a.get_parent()) || out.includes(a)) continue;
      const [x, y] = a.get_transformed_position();
      const lm = Main.layoutManager;                                // chrome of monitors without a cube stays as it is
      const mons = this._viewMons;
      if (mons.some(m => this._inMonitor(m, x + a.width / 2, y + a.height / 2))) out.push(a);
    }
    return out;
  },

  // give every window actor back to GNOME's window group, visible as Mutter has it
  _releaseWindows() {
    this._releasing = true;                          // GNOME's own visibility from here on (see _keepShown)
    const wm = global.workspace_manager;
    const active = wm.get_workspace_by_index(wm.get_active_workspace_index());
    // restore in stacking order (bottom first) so window_group order matches Mutter's
    for (const actor of global.get_window_actors()) {
      const m = this._winByActor.get(actor);
      if (!m) continue;
      actor.get_parent()?.remove_child(actor);
      (m.parent ?? global.window_group).add_child(actor);
      const w = actor.meta_window;
      actor.visible = !!(w && !w.minimized && (w.is_on_all_workspaces() || w.located_on_workspace(active)));
    }
    for (const m of [...this._moved]) {
      Shell.util_set_hidden_from_pick(m.actor, false);
      for (const [o, id] of m.ids) { try { o.disconnect(id); } catch (_e) { /* gone */ } }
    }
    this._releasing = false;
  },

  // the real panels and docks come back
  _releaseChrome() {
    this._chromeFlat();
    for (const {a, opacity} of this._chromeState) {
      a.opacity = opacity;
      Shell.util_set_hidden_from_pick(a, false);
    }
    this._chromeState = [];
    this._releaseStruts();
  },
};
