// SPDX-License-Identifier: GPL-2.0-or-later
// Dragging a window against the screen edge to move it to the next workspace. Mixed into CubeScene by boot.js.
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

export const DragMixin = {
  // --- dragging a window to the edge of the face moves it to the neighbour workspace (FR-25) -----

  _grabBegin(win, op) {
    // Super+drag arrives as MOVING | UNCONSTRAINED (1025), so look at the base operation only
    const base = op & ~1024;
    if (!win || (base !== Meta.GrabOp.MOVING && base !== Meta.GrabOp.KEYBOARD_MOVING)) return;
    this._dragWin = win;
    const r = win.get_frame_rect();
    this._dragRect = {x: r.x, y: r.y, width: r.width, height: r.height};
    this._edgeSwitched = false;
    this._edge = {since: 0, armed: true};
    this._edgeId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 60, () => this._edgeTick());
  },

  _grabEnd() {
    if (this._edgeId) GLib.source_remove(this._edgeId);
    this._edgeId = 0;
    const win = this._dragWin, r = this._dragRect;
    const switched = this._edgeSwitched || !!this._edge?.inZone;
    this._dragWin = null; this._edge = null; this._dragRect = null; this._edgeSwitched = false;
    // Releasing a window at the screen edge makes Mutter tile it. After an edge switch that is not
    // what the user meant: put the window back to the size and place it had when the drag began.
    if (switched && win && r) {
      if (this._restoreId) GLib.source_remove(this._restoreId);
      this._restoreId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 120, () => {
        this._restoreId = 0;
        try {
          win.unmaximize();                               // also undoes edge tiling
          win.move_resize_frame(true, r.x, r.y, r.width, r.height);
        } catch (e) { logError(e, 'cube3d edge restore'); }
        return GLib.SOURCE_REMOVE;
      });
    }
  },

  _edgeTick() {
    if (!this._root || !this._dragWin) { this._edgeId = 0; return GLib.SOURCE_REMOVE; }
    const [x, py] = global.get_pointer();
    const mon = this.monitorAt(x, py);
    if (!this.containsPoint(x, py)) { this._edge.since = 0; return GLib.SOURCE_CONTINUE; }
    const zone = this._settings.get_int('edge-zone');
    let dir = x >= mon.x + mon.width - zone ? 1 : x < mon.x + zone ? -1 : 0;
    if (dir && Main.layoutManager.monitors.some(m => m !== mon && (dir > 0 ? m.x === mon.x + mon.width : m.x + m.width === mon.x)))
      dir = 0;                                        // the pointer goes on to the neighbour monitor
    this._edge.inZone = !!dir;
    if (!dir) { this._edge.since = 0; this._edge.armed = true; return GLib.SOURCE_CONTINUE; }
    if (!this._edge.armed) return GLib.SOURCE_CONTINUE;
    const now = GLib.get_monotonic_time() / 1000;
    if (!this._edge.since) this._edge.since = now;
    if (now - this._edge.since >= this._settings.get_int('edge-delay')) {
      this._edge.armed = false;                       // re-arm only after leaving the edge
      this._edgeSwitched = true;
      this.moveWindowToNeighbour(this._dragWin, dir);
    }
    return GLib.SOURCE_CONTINUE;
  },

  // Move a window one workspace left or right with wrap-around, and turn the cube with it.
  moveWindowToNeighbour(win, dir) {
    if (!this._root || !win) return;
    if (this._sets) {                              // along the workspaces of the window's monitor
      const v = this._viewFor(win);
      if (v) this.focusView(v);
      if (this._sets.moveWindow(win, dir)) this.rotateBy(dir);
      return;
    }
    const {N} = this._geom;
    const wm = global.workspace_manager;
    const to = this._mod(wm.get_active_workspace_index() + dir, N);
    win.change_workspace_by_index(to, false);
    this.rotateBy(dir);
  },
};
