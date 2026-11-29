// SPDX-License-Identifier: GPL-2.0-or-later
// Separate workspaces for each monitor (section 25 of REQUIREMENTS.md).
//
// GNOME has one active workspace for all monitors. The real workspaces are divided among the
// monitors (with M monitors, monitor k owns the workspaces with index mod M = k) and every monitor
// has its own current workspace. Mutter's active workspace is the current one of the focus
// monitor. A window is shown when its workspace is the current one of its monitor: for the focus
// monitor that happens by itself, for the other monitors the windows of their current workspace are
// made sticky ("on all workspaces", visible and usable whatever workspace is active) and every other
// window is unstuck and kept on its own workspace, where Mutter hides it.
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import Meta from 'gi://Meta';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

export class WorkspaceSets {
  constructor(settings, notify) {
    this._settings = settings;
    this._notify = notify;
    this._active = false;
    this._rec = new Map();        // MetaWindow -> {ws, ids: [[obj, id]]}: the workspace it should be on
    this._stuck = new Set();      // windows we made sticky
    this._applying = false;
    this._ids = [];
    this._events = [];            // the last events, for bug reports (describe())
    this._debug = false;
    this.onExternalSwitch = null;   // (slot, fromWorkspace, toWorkspace)
    this._applyTimes = [];
    this._fixTries = 0;           // attempts at the GNOME settings, to avoid an endless restart loop
  }

  _ev(text) { if (this._debug) log(`cube3d sets: ${text}`);
    this._events.push(`${Math.round(GLib.get_monotonic_time() / 1000) % 100000} ${text}`); if (this._events.length > 60) this._events.shift(); }

  // events that follow our own changes within this time are echoes, not user actions
  _echo() { return GLib.get_monotonic_time() - (this._lastApply ?? 0) < 250000; }

  get active() { return this._active; }

  // ---- ownership -----------------------------------------------------------------------------

  owner(ws) { return ws % this._slots.length; }
  owned(k) {
    const out = [];
    for (let w = k; w < global.workspace_manager.get_n_workspaces(); w += this._slots.length) out.push(w);
    return out;
  }
  current(k) { return this._current[k]; }
  get currents() { return [...this._current]; }       // every monitor's current workspace, by slot
  get focusSlot() { return this._focusK; }
  slotOfMonitor(index) { return this._slots.indexOf(index); }
  monitorOfSlot(k) { return this._slots[k]; }

  slotAtPointer() {
    const [x, y] = global.get_pointer();
    const mons = Main.layoutManager.monitors;
    const m = mons.find(m => x >= m.x && y >= m.y && x < m.x + m.width && y < m.y + m.height);
    const k = m ? this.slotOfMonitor(m.index) : -1;
    return k >= 0 ? k : 0;
  }

  // ---- start and stop ------------------------------------------------------------------------

  start() {
    this.stop();
    if (!this._settings.get_boolean('separate-workspaces')) return;
    const lm = Main.layoutManager;
    const mutter = new Gio.Settings({schema_id: 'org.gnome.mutter'});
    // the workspace count follows the monitors: workspaces-per-monitor for each (4 for one monitor, 8 for two)
    const M = lm.monitors.length;
    const want = Math.max(1, M) * this._settings.get_int('workspaces-per-monitor');
    const wm = global.workspace_manager;
    this._watch(wm, 'notify::n-workspaces', () => this._queueRestart());
    this._watch(lm, 'monitors-changed', () => { this._fixTries = 0; this._queueRestart(); });
    // the GNOME settings the feature needs; we set them ourselves and start again once they took
    const primary = mutter.get_boolean('workspaces-only-on-primary');
    const count = mutter.get_boolean('dynamic-workspaces') || wm.get_n_workspaces() !== want;
    if (primary || count) {
      if (++this._fixTries > 5) {                      // the settings do not stick: stop trying (and say so once)
        this._ev(`giving up after ${this._fixTries - 1} attempts at the GNOME settings`);
        if (this._fixTries === 6) this._notify('Separate workspaces could not be set up: GNOME keeps workspaces on the primary monitor only, or the number of workspaces does not stay fixed.');
        return;
      }
      this._fixSettings(mutter, want, M, primary, count);
      this._queueRestart();                            // started again once the settings have taken
      return;
    }
    this._fixTries = 0;
    if (M < 2) return;                                 // one monitor: just the fixed number of workspaces
    // monitors in a fixed order: the primary first, then by position
    const others = lm.monitors.filter(m => m !== lm.primaryMonitor).sort((a, b) => a.x - b.x);
    this._slots = [lm.primaryMonitor.index, ...others.map(m => m.index)];
    this._begin();
  }

  // The GNOME settings the feature needs: workspaces on all monitors, and a fixed number of
  // workspaces, a multiple of the number of monitors. The old values are kept so that switching
  // the feature off restores them.
  _fixSettings(mutter, want, monitors, primary, count) {
    const done = [];
    if (primary) {
      if (this._settings.get_string('prev-primary-only') === '')
        this._settings.set_string('prev-primary-only', 'true');
      mutter.set_boolean('workspaces-only-on-primary', false);
      done.push('workspaces are now on all monitors');
    }
    if (count) {
      const prefs = new Gio.Settings({schema_id: 'org.gnome.desktop.wm.preferences'});
      if (this._settings.get_string('prev-dynamic') === '') {
        this._settings.set_string('prev-dynamic', mutter.get_boolean('dynamic-workspaces') ? 'true' : 'false');
        this._settings.set_int('prev-num', prefs.get_int('num-workspaces'));
      }
      mutter.set_boolean('dynamic-workspaces', false);
      prefs.set_int('num-workspaces', want);
      done.push(`${want} workspaces for ${monitors} monitor${monitors === 1 ? '' : 's'}`);
    }
    this._ev(`fixed GNOME settings: ${done.join('; ')}`);
    if (this._fixTries <= 1)                                   // only once, not on every retry
      this._notify(`Separate workspaces: ${done.join(', ')}. Your settings come back when you switch the feature off.`);
  }

  // Give back the GNOME settings this feature changed.
  _restoreSettings() {
    this._fixTries = 0;
    const mutter = new Gio.Settings({schema_id: 'org.gnome.mutter'});
    if (this._settings.get_string('prev-dynamic') !== '') {
      const prefs = new Gio.Settings({schema_id: 'org.gnome.desktop.wm.preferences'});
      mutter.set_boolean('dynamic-workspaces', this._settings.get_string('prev-dynamic') === 'true');
      if (this._settings.get_int('prev-num') > 0) prefs.set_int('num-workspaces', this._settings.get_int('prev-num'));
      this._settings.set_string('prev-dynamic', '');
      this._settings.set_int('prev-num', -1);
    }
    if (this._settings.get_string('prev-primary-only') !== '') {
      mutter.set_boolean('workspaces-only-on-primary', this._settings.get_string('prev-primary-only') === 'true');
      this._settings.set_string('prev-primary-only', '');
    }
  }

  _begin() {
    const wm = global.workspace_manager;
    const M = this._slots.length;
    this._active = true;
    // current workspaces: the active one for the monitor of the focused window, the first owned one for the rest
    const fw = global.display.focus_window;
    const fk = fw ? this.slotOfMonitor(fw.get_monitor()) : -1;
    this._focusK = fk >= 0 ? fk : this.owner(wm.get_active_workspace_index());
    this._current = this._slots.map((_m, k) => this.owned(k)[0]);
    this._current[this._focusK] = wm.get_active_workspace_index() % M === this._focusK
      ? wm.get_active_workspace_index() : this.owned(this._focusK)[0];
    // windows keep their workspace when their monitor owns it; otherwise they join the monitor's current one
    for (const actor of global.get_window_actors()) this._track(actor.meta_window, true);
    this._watch(global.window_manager, 'map', (wmgr, actor) => this._track(actor.meta_window));
    this._watch(global.window_manager, 'switch-workspace', (wmgr, from, to) => this._onSwitched(to));
    this._watch(global.display, 'window-entered-monitor', (d, mon, win) => this._onEnteredMonitor(win, mon));
    this._watch(global.display, 'notify::focus-window', () => this._onFocus());
    this.apply();
  }

  stop({restoreSettings = false} = {}) {
    if (this._restartId) { GLib.source_remove(this._restartId); this._restartId = 0; }
    if (this._stopId) { GLib.source_remove(this._stopId); this._stopId = 0; }
    for (const [obj, id] of this._ids) { try { obj.disconnect(id); } catch (_e) { /* gone */ } }
    this._ids = [];
    if (this._active) {
      this._applying = true;
      try {
        // back to GNOME's single workspace: what is on screen now stays on screen (it joins the
        // active workspace), everything else stays on its own workspace
        const active = global.workspace_manager.get_active_workspace_index();
        for (const w of this._stuck) { try { w.unstick(); } catch (_e) { /* gone */ } }
        for (const [w, r] of this._rec) {
          for (const [o, id] of r.ids) { try { o.disconnect(id); } catch (_e) { /* gone */ } }
          const k = this.slotOfMonitor(w.get_monitor());
          const to = k >= 0 && r.ws === this._current[k] ? active : r.ws;
          try { if (w.get_workspace() && w.get_workspace().index() !== to) w.change_workspace_by_index(to, false); } catch (_e) { /* gone */ }
        }
      } finally { this._applying = false; }
    }
    this._stuck.clear();
    this._rec.clear();
    this._active = false;
    if (restoreSettings) this._restoreSettings();
  }

  _watch(obj, signal, fn) { this._ids.push([obj, obj.connect(signal, fn)]); }

  _queueRestart() {
    if (this._restartId) return;
    this._restartId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 300, () => { this._restartId = 0; this.start(); return GLib.SOURCE_REMOVE; });
  }

  // ---- windows -------------------------------------------------------------------------------

  _manageable(w) {
    return w && w.get_window_type() === Meta.WindowType.NORMAL && !w.get_transient_for();
  }

  _track(w, initial = false) {
    if (!this._active || !this._manageable(w) || this._rec.has(w)) return;
    const mon = w.get_monitor();
    const k = this.slotOfMonitor(mon);
    if (k < 0) return;
    if (w.is_on_all_workspaces() && !this._stuck.has(w)) return;     // the user's own sticky window: leave it
    let ws = w.get_workspace()?.index();
    if (ws === undefined || ws === null || this.owner(ws) !== k) ws = this._current[k];
    const r = {ws, ids: []};
    r.ids.push([w, w.connect('workspace-changed', () => this._onWsChanged(w))]);
    r.ids.push([w, w.connect('unmanaged', () => this._untrack(w))]);
    this._rec.set(w, r);
    if (!initial) this.apply();
  }

  _untrack(w) {
    const r = this._rec.get(w);
    if (!r) return;
    for (const [o, id] of r.ids) { try { o.disconnect(id); } catch (_e) { /* gone */ } }
    this._rec.delete(w);
    this._stuck.delete(w);
  }

  _onWsChanged(w) {
    if (this._applying || this._stuck.has(w) || this._echo()) return;
    const r = this._rec.get(w);
    const ws = w.get_workspace()?.index();
    if (!r || ws === undefined || ws === null) return;
    r.ws = ws;
    const k = this.slotOfMonitor(w.get_monitor());
    if (this.owner(ws) !== k) {                        // moved to a workspace that belongs to another monitor: follow it
      w.move_to_monitor(this._slots[this.owner(ws)]);
      return;
    }
    this.apply();
  }

  _onEnteredMonitor(w, mon) {
    const r = this._rec.get(w);
    if (!r || this._applying) return;
    this._ev(`entered monitor ${mon}: ${w.get_title()}`);
    const k = this.slotOfMonitor(mon);
    if (k < 0) return;
    if (this.owner(r.ws) !== k) r.ws = this._current[k];
    this.apply();
  }

  _onSwitched(to) {
    if (this._applying || !this._current || this._echo()) return;
    this._ev(`switched to ${to}`);
    const j = this.owner(to);
    if (to === this._current[j] && j === this._focusK) return;      // our own switch
    const from = this._current[j];
    this._current[j] = to;
    this._focusK = j;
    this.apply();
    if (from !== to) this.onExternalSwitch?.(j, from, to);       // a switch by GNOME itself (Super+number, the panel, the Overview)
  }

  _onFocus() {
    if (this._applying || this._echo()) return;
    const w = global.display.focus_window;
    if (!w || !this._rec.has(w)) return;
    const k = this.slotOfMonitor(w.get_monitor());
    if (k >= 0 && k !== this._focusK) { this._ev(`focus moved to monitor slot ${k}: ${w.get_title()}`); this._focusK = k; this.apply(); }
  }

  // ---- the three-phase state change --------------------------------------------------------

  apply() {
    if (!this._active) return;
    if (this._applying) { this._again = true; return; }
    if (this._tooBusy()) return;
    this._applying = true;
    try {
      const plan = this._plan();
      const keep = global.display.focus_window;                // activating a workspace lets Mutter pick a new focus window: keep the user's
      const stack = this._stacking();                          // ... and it reshuffles the stacking: remember the order
      this._ev(`apply plan ${JSON.stringify(plan.map(([w, r, st]) => [w.get_title(), r.ws, st]))} current ${JSON.stringify(this._current)} focus ${this._focusK}`);
      this._keepVisible(plan);                                 // 1. keep visible what must stay visible
      this._activateFocusWorkspace();                          // 2. the focus monitor's workspace is the active one
      this._parkTheRest(plan);                                 // 3. put everything else back on its own workspace
      this._restoreFocus(keep);
      this._restoreStacking(stack);
      this._ev('apply done');
    } finally { this._applying = false; this._lastApply = GLib.get_monotonic_time(); }
    if (this._again) { this._again = false; this.apply(); }
  }

  // safety: more than 40 runs in one second means two handlers are chasing each other; stop managing
  _tooBusy() {
    const now = GLib.get_monotonic_time();
    this._applyTimes = this._applyTimes.filter(t => now - t < 1000000);
    this._applyTimes.push(now);
    if (this._applyTimes.length <= 40) return false;
    this._ev('too many updates, stopping');
    log(`cube3d workspace sets stopped: ${this._events.join(' | ')}`);
    this._again = false;
    if (!this._stopId) this._stopId = GLib.idle_add(GLib.PRIORITY_DEFAULT, () => { this._stopId = 0; this.stop(); return GLib.SOURCE_REMOVE; });
    return true;
  }

  // [window, record, mustBeSticky] for every managed window: a window is shown when its workspace
  // is its monitor's current one, and sticky when that monitor is not the focus monitor
  _plan() {
    const plan = [];
    for (const [w, r] of this._rec) {
      const k = this.slotOfMonitor(w.get_monitor());
      if (k < 0) continue;
      plan.push([w, r, r.ws === this._current[k] && k !== this._focusK]);
    }
    return plan;
  }

  _keepVisible(plan) {
    for (const [w, , sticky] of plan)
      if (sticky && !this._stuck.has(w)) { this._ev(`stick ${w.get_title()}`); w.stick(); this._stuck.add(w); }
  }

  _activateFocusWorkspace() {
    const wm = global.workspace_manager;
    const target = this._current[this._focusK];
    if (wm.get_active_workspace_index() === target) return;
    this._ev(`activate ${target}`);
    wm.get_workspace_by_index(target).activate(global.get_current_time());
  }

  // unstick (that lands a window on the active workspace) and put it back on its own workspace
  _parkTheRest(plan) {
    for (const [w, r, sticky] of plan) {
      if (sticky) continue;
      if (this._stuck.has(w)) { this._ev(`unstick ${w.get_title()}`); w.unstick(); this._stuck.delete(w); }
      if (w.get_workspace()?.index() !== r.ws) { this._ev(`move ${w.get_title()} to ${r.ws}`); w.change_workspace_by_index(r.ws, false); }
    }
  }

  // the managed windows from bottom to top
  _stacking() {
    return global.display.sort_windows_by_stacking([...this._rec.keys()].filter(w => !w.minimized));
  }

  // Sticking, unsticking and activating workspaces move windows in the stack (the one that was on top
  // of a monitor ended up below others): put the managed windows back in their old order.
  _restoreStacking(before) {
    const now = global.display.sort_windows_by_stacking(before.filter(w => this._rec.has(w)));
    const old = before.filter(w => this._rec.has(w));
    if (now.every((w, i) => w === old[i])) return;
    this._ev('restack');
    for (const w of old) { try { w.raise(); } catch (_e) { /* gone */ } }
  }

  _restoreFocus(keep) {
    if (!keep || !this._rec.has(keep) || global.display.focus_window === keep) return;
    const k = this.slotOfMonitor(keep.get_monitor());
    if (k >= 0 && this._rec.get(keep).ws === this._current[k] && !keep.minimized) {
      this._ev(`refocus ${keep.get_title()}`);
      keep.focus(global.get_current_time());
    }
  }

  // ---- actions -------------------------------------------------------------------------------

  setCurrent(k, ws, {focus = true} = {}) {
    if (!this._active || this.owner(ws) !== k) return;
    this._current[k] = ws;
    if (focus) this._focusK = k;
    this.apply();
  }

  // move a window to the next owned workspace of its monitor (wraps)
  moveWindow(w, dir) {
    const r = this._rec.get(w);
    if (!r) return false;
    const own = this.owned(this.slotOfMonitor(w.get_monitor()));
    const i = own.indexOf(r.ws);
    r.ws = own[(i + dir + own.length) % own.length];
    this.apply();
    return true;
  }

  // the workspace a managed window should be on (undefined: not managed)
  workspaceOf(w) { return this._rec.get(w)?.ws; }

  describe() {
    return {
      events: this._events,
      slots: this._slots, current: this._current, focus: this._focusK,
      windows: [...this._rec].map(([w, r]) => [w.get_title(), w.get_monitor(), r.ws, this._stuck.has(w), w.get_workspace()?.index() ?? null]),
    };
  }
}
