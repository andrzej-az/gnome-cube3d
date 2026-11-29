// SPDX-License-Identifier: GPL-2.0-or-later
// GNOME's Overview with separate workspaces per monitor: every monitor shows only its own
// workspaces (large strip and thumbnail bar) and only the windows that belong to them.
//
// It patches private classes of the shell (Workspace, WorkspaceThumbnail, WorkspacesView,
// WorkspacesDisplay, ThumbnailsBox). Every patch falls back to the original when the feature is off,
// and uninstall() puts all originals back. Each monitor gets its own scroll adjustment in "own
// workspace" units (0 .. n-1 over the workspaces it owns), driven by the monitor's current workspace.
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as WorkspaceModule from 'resource:///org/gnome/shell/ui/workspace.js';
import * as ViewModule from 'resource:///org/gnome/shell/ui/workspacesView.js';
import * as ThumbModule from 'resource:///org/gnome/shell/ui/workspaceThumbnail.js';

const SWITCH_TIME = 250;     // as in workspacesView.js

export class OverviewFilter {
  constructor(sets) {
    this._sets = sets;
    this._saved = [];
    this._adjs = new Map();
    this._ids = [];
  }

  // ---- state of the sets ---------------------------------------------------------------------

  // slot of a monitor, -1 when the filter does not apply (feature off, one monitor)
  _slot(monitorIndex) {
    const s = this._sets;
    return s?.active ? s.slotOfMonitor(monitorIndex) : -1;
  }

  // position of the monitor's current workspace among the workspaces it owns
  _pos(k) {
    const own = this._sets.owned(k);
    return Math.max(0, own.indexOf(this._sets.current(k)));
  }

  // which workspace a window belongs to (the sets know it even for windows that are shown on all)
  _wsOf(win) {
    return this._sets.workspaceOf(win) ?? win.get_workspace()?.index();
  }

  // the scroll adjustment of a monitor's views; reset: jump to the current workspace first
  _adjFor(k, reset = false) {
    const n = this._sets.owned(k).length;
    let adj = this._adjs.get(k);
    if (!adj) {
      adj = new St.Adjustment({lower: 0, upper: n, page_size: 1, page_increment: 1, step_increment: 0, value: this._pos(k)});
      this._adjs.set(k, adj);
    }
    adj.upper = n;
    if (reset) { adj.remove_transition('value'); adj.value = this._pos(k); }
    return adj;
  }

  // ---- install and uninstall -----------------------------------------------------------------

  _patch(proto, name, make) {
    const orig = proto[name];
    this._saved.push([proto, name, orig]);
    proto[name] = make(orig);
  }

  install() {
    const F = this;
    const View = ViewModule.WorkspacesView.prototype;
    const Display = ViewModule.WorkspacesDisplay.prototype;
    const Box = ThumbModule.ThumbnailsBox.prototype;

    // which windows a workspace (and its thumbnail) shows: those that belong to it on its monitor
    this._patch(WorkspaceModule.Workspace.prototype, '_isMyWindow', orig => function (window) {
      const k = F._slot(this.monitorIndex);
      if (k < 0 || !this.metaWorkspace) return orig.call(this, window);
      return window.get_monitor() === this.monitorIndex && F._wsOf(window) === this.metaWorkspace.index();
    });
    this._patch(ThumbModule.WorkspaceThumbnail.prototype, '_isMyWindow', orig => function (actor) {
      const k = F._slot(this.monitorIndex);
      if (k < 0) return orig.call(this, actor);
      const win = actor.meta_window;
      return win.get_monitor() === this.monitorIndex && F._wsOf(win) === this.metaWorkspace.index();
    });

    // the strip of a monitor holds only the workspaces it owns
    this._patch(View, '_updateWorkspaces', orig => function () {
      const k = F._slot(this._monitorIndex);
      if (k < 0) return orig.call(this);
      F._bindView(this, k);
      const wm = global.workspace_manager;
      const want = F._sets.owned(k).map(i => wm.get_workspace_by_index(i));
      this._workspaces = this._workspaces.filter(w => {
        if (want.includes(w.metaWorkspace)) return true;
        w.destroy();
        return false;
      });
      for (const mw of want) {
        if (this._workspaces.some(w => w.metaWorkspace === mw)) continue;
        const w = new WorkspaceModule.Workspace(mw, this._monitorIndex, this._overviewAdjustment);
        this.add_child(w);
        this._workspaces.push(w);
      }
      this._workspaces.sort((a, b) => a.metaWorkspace.index() - b.metaWorkspace.index());
      this._workspaces.forEach((w, i) => this.set_child_at_index(w, i));
      this._updateWorkspacesState();
      this._updateVisibility();
      this._raiseActiveWorkspace();
    });
    this._patch(View, 'getActiveWorkspace', orig => function () {
      const k = F._slot(this._monitorIndex);
      if (k < 0) return orig.call(this);
      return this._workspaces[Math.min(F._pos(k), this._workspaces.length - 1)];
    });
    this._patch(View, '_scrollToActive', orig => function () {
      const k = F._slot(this._monitorIndex);
      if (k < 0) return orig.call(this);
      this._animating = true;
      this._updateVisibility();
      this._scrollAdjustment.remove_transition('value');
      this._scrollAdjustment.ease(F._pos(k), {
        duration: SWITCH_TIME,
        mode: Clutter.AnimationMode.EASE_OUT_CUBIC,
        onComplete: () => { this._animating = false; this._updateVisibility(); },
      });
    });
    this._patch(View, '_updateVisibility', orig => function () {
      const k = F._slot(this._monitorIndex);
      if (k < 0) return orig.call(this);
      const active = F._pos(k);
      const single = this._fitModeAdjustment.value === ViewModule.FitMode.SINGLE;
      this._workspaces.forEach((w, i) => {
        if (this._animating || this._gestureActive || !single) w.show();
        else w.visible = Math.abs(i - active) <= 1;
      });
    });
    this._patch(View, '_onScrollAdjustmentChanged', orig => function () {
      const k = F._slot(this._monitorIndex);
      if (k < 0) return orig.call(this);
      if (!this.has_allocation()) return;
      const adj = this._scrollAdjustment;
      const allowSwitch = adj.get_transition('value') === null && !this._gestureActive;
      const current = Math.round(adj.value);
      if (allowSwitch && F._pos(k) !== current) {
        const w = this._workspaces[current] ?? this._workspaces[this._workspaces.length - 1];
        w?.metaWorkspace.activate(global.get_current_time());
      }
      this._updateWorkspacesState();
      this.queue_relayout();
    });
    this._patch(View, '_getFirstFitAllWorkspaceBox', orig => function (box, spacing, vertical) {
      const k = F._slot(this._monitorIndex);
      if (k < 0) return orig.call(this, box, spacing, vertical);
      const n = this._workspaces.length;
      const [width, height] = box.get_size();
      const [workspace] = this._workspaces;
      const fitAllBox = new Clutter.ActorBox();
      let [x1, y1] = box.get_origin();
      if (vertical) {
        const availableHeight = height - spacing * (n + 1);
        let workspaceHeight = availableHeight / n;
        const [, workspaceWidth] = workspace.get_preferred_width(workspaceHeight);
        y1 = spacing;
        if (workspaceWidth > width) {
          [, workspaceHeight] = workspace.get_preferred_height(width);
          y1 += Math.max((availableHeight - workspaceHeight * n) / 2, 0);
        }
        fitAllBox.set_size(width, workspaceHeight);
      } else {
        const availableWidth = width - spacing * (n + 1);
        let workspaceWidth = availableWidth / n;
        const [, workspaceHeight] = workspace.get_preferred_height(workspaceWidth);
        x1 = spacing;
        if (workspaceHeight > height) {
          [, workspaceWidth] = workspace.get_preferred_width(height);
          x1 += Math.max((availableWidth - workspaceWidth * n) / 2, 0);
        }
        fitAllBox.set_size(workspaceWidth, height);
      }
      fitAllBox.set_origin(x1, y1);
      return fitAllBox;
    });

    // touch swipes and the page keys move through all workspaces: not meaningful here, so they do nothing
    this._patch(Display, '_switchWorkspaceBegin', orig => function (...args) {
      if (F._sets?.active) return;
      orig.apply(this, args);
    });
    this._patch(Display, '_onKeyPressEvent', orig => function (actor, event) {
      if (F._sets?.active && [Clutter.KEY_Page_Up, Clutter.KEY_Page_Down, Clutter.KEY_Home, Clutter.KEY_End].includes(event.get_key_symbol()))
        return Clutter.EVENT_PROPAGATE;
      return orig.call(this, actor, event);
    });

    // the thumbnail bar of a monitor holds only the thumbnails of its workspaces
    this._patch(Box, '_createThumbnails', orig => function () {
      const k = F._slot(this._monitorIndex);
      if (k >= 0 || this._origAdjustment) F._bindBox(this, k);
      return orig.call(this);
    });
    this._patch(Box, 'addThumbnails', orig => function (start, count) {
      const k = F._slot(this._monitorIndex);
      if (k < 0) return orig.call(this, start, count);
      F._bindBox(this, k);                    // boxes built during 'showing' miss _createThumbnails' binding
      const have = new Set(this._thumbnails.map(t => t.metaWorkspace.index()));
      for (const i of F._sets.owned(k)) {
        if (have.has(i)) continue;
        this._spliceIndex = 0;                // no slide-in animation for a thumbnail added here
        orig.call(this, i, 1);
      }
    });
    this._patch(Box, '_workspacesChanged', orig => function () {
      if (F._slot(this._monitorIndex) < 0) return orig.call(this);
      const box = this;
      F._sources ??= new Set();
      const id = GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
        F._sources.delete(id);
        if (box.get_stage() && Main.overview.visible) { box._destroyThumbnails(); box._createThumbnails(); }
        return GLib.SOURCE_REMOVE;
      });
      F._sources.add(id);
    });
    this._patch(Box, '_updateIndicator', orig => function () {
      const k = F._slot(this._monitorIndex);
      if (k < 0) return orig.call(this);
      this._animatingIndicator = this._scrollAdjustment.value !== F._pos(k);
      if (!this._animatingIndicator) this._queueUpdateStates();
      this.queue_relayout();
    });

    // The mouse wheel (over the Overview or the top bar) moves GNOME to the next workspace in the global
    // order, which belongs to the other monitor every second step: it switches only the monitor under
    // the pointer, along its own workspaces.
    this._hadOwnScroll = Object.hasOwn(Main.wm, 'handleWorkspaceScroll');
    this._origScroll = Main.wm.handleWorkspaceScroll;
    Main.wm.handleWorkspaceScroll = event => this._scroll(event);

    // whenever a switch happened, every monitor's strip scrolls to its own current workspace
    this._ids.push(global.window_manager.connect('switch-workspace', () => this._afterSwitch()));
  }

  _scroll(event) {
    const s = this._sets;
    if (!s?.active) return this._origScroll.call(Main.wm, event);
    if (event.type() !== Clutter.EventType.SCROLL) return Clutter.EVENT_PROPAGATE;
    const dir = event.get_scroll_direction();
    const step = dir === Clutter.ScrollDirection.UP || dir === Clutter.ScrollDirection.LEFT ? -1
      : dir === Clutter.ScrollDirection.DOWN || dir === Clutter.ScrollDirection.RIGHT ? 1 : 0;
    if (!step) return Clutter.EVENT_PROPAGATE;                     // smooth scrolling is ignored, as in GNOME
    const now = GLib.get_monotonic_time();
    if (now - (this._lastScroll ?? 0) < 250000) return Clutter.EVENT_STOP;
    this._lastScroll = now;
    const [x, y] = event.get_coords();
    const mon = Main.layoutManager.monitors.find(m => x >= m.x && y >= m.y && x < m.x + m.width && y < m.y + m.height);
    const k = mon ? s.slotOfMonitor(mon.index) : -1;
    if (k < 0) return Clutter.EVENT_STOP;
    const own = s.owned(k);
    const to = own[own.indexOf(s.current(k)) + step];
    if (to !== undefined) s.setCurrent(k, to);
    return Clutter.EVENT_STOP;
  }

  // A monitor's strip scrolls with the monitor's own adjustment, not with the shared one it was
  // built with (by GNOME, or by dash-to-panel, which replaces the display's _updateWorkspacesViews)
  _bindView(view, k) {
    const adj = this._adjs.get(k) && view._scrollAdjustment === this._adjs.get(k) ? null : this._adjFor(k, true);
    if (!adj) return;
    view._scrollAdjustment?.disconnectObject(view);
    view._scrollAdjustment = adj;
    adj.connectObject('notify::value', view._onScrollAdjustmentChanged.bind(view), view);
  }

  // The thumbnail bar of the primary monitor lives as long as the Overview: give it the adjustment of
  // the monitor (k >= 0), or the shell's own again (k < 0)
  _bindBox(box, k) {
    this._origAdjustment ??= Main.overview._overview.controls._workspaceAdjustment;
    const adj = k >= 0 ? this._adjFor(k, true) : this._origAdjustment;
    if (box._scrollAdjustment === adj) return;
    box._scrollAdjustment.disconnectObject(box);
    box._scrollAdjustment = adj;
    adj.connectObject('notify::value', () => box._updateIndicator(), box);
    box._origAdjustment = this._origAdjustment;
  }

  _afterSwitch() {
    if (this._idle) return;
    this._idle = GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
      this._idle = 0;
      if (!this._sets?.active || !Main.overview.visible) return GLib.SOURCE_REMOVE;
      const display = Main.overview._overview.controls._workspacesDisplay;
      for (const v of display._workspacesViews ?? [])
        v._workspacesView?._scrollToActive?.();          // secondary monitors wrap their view
      for (const v of display._workspacesViews ?? [])
        v._scrollToActive?.();
      return GLib.SOURCE_REMOVE;
    });
  }

  uninstall() {
    for (const id of this._ids) { try { global.window_manager.disconnect(id); } catch (_e) { /* gone */ } }
    this._ids = [];
    if (this._idle) GLib.source_remove(this._idle);
    this._idle = 0;
    for (const id of this._sources ?? []) GLib.source_remove(id);
    this._sources = new Set();
    if (this._origScroll) {
      if (this._hadOwnScroll) Main.wm.handleWorkspaceScroll = this._origScroll;
      else delete Main.wm.handleWorkspaceScroll;
    }
    this._origScroll = null;
    for (const [proto, name, orig] of this._saved.reverse()) proto[name] = orig;
    this._saved = [];
    try {
      const box = Main.overview._overview?.controls?._thumbnailsBox;
      if (box && this._origAdjustment) this._bindBox(box, -1);
    } catch (_e) { /* shell is going away */ }
    this._origAdjustment = null;
    this._adjs.clear();
  }
}
