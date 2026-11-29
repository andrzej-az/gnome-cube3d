// SPDX-License-Identifier: GPL-2.0-or-later
import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const EXTENSION_ACTIVE = 1;                       // ExtensionState.ACTIVE
const DESKTOP_CUBE = 'desktop-cube@schneegans.github.com';

export class Cube3DImpl {
  // modules: {CubeScene, CubeInput, WorkspaceSets, OverviewFilter}, imported by the loader
  constructor(ext, modules) {
    this._ext = ext;
    this._CubeScene = modules.CubeScene;
    this._CubeInput = modules.CubeInput;
    this._WorkspaceSets = modules.WorkspaceSets;
    this._OverviewFilter = modules.OverviewFilter;
    this.path = ext.path;
  }

  gettext(s) { return this._ext.gettext(s); }

  enable() {
    this._settings = this._ext.getSettings();
    this._warned = new Set();
    this.scene = new this._CubeScene(this._settings);
    this.scene.onFlat = () => this.exit();
    this.scene.onClosed = () => { this._input?.destroy(); this._input = null; };
    this._installShortcuts();
    this._installGuards();
    this._installSwitchAnimation();
    this._installGate();
    this._preloadId = GLib.idle_add(GLib.PRIORITY_LOW, () => { this._preloadId = 0; this.scene?.preload(); return GLib.SOURCE_REMOVE; });
    this._setupSets();
  }

  disable() {
    this._cancelFirstFrame();
    for (const id of this._setsSettingIds ?? []) this._settings.disconnect(id);
    this._setsSettingIds = [];
    this._overviewFilter?.uninstall();
    this._overviewFilter = null;
    this.sets?.stop();
    this.sets = null;
    this._uninstallSwitchAnimation();
    this._uninstallShortcuts();
    this._uninstallGate();
    if (this._preloadId) GLib.source_remove(this._preloadId);
    this._preloadId = 0;
    this._uninstallGuards();
    this._input?.destroy();
    this._input = null;
    this.scene?.destroy();
    this.scene = null;
    this._settings = null;
    this._warned = null;
  }

  // ---- shortcuts ---------------------------------------------------------------------------

  _installShortcuts() {
    const S = this._settings;
    Main.wm.addKeybinding('toggle-cube', S, Meta.KeyBindingFlags.NONE, Shell.ActionMode.NORMAL, () => this.toggle());
    // Zoom = move the cube away from the viewer and back (only while the cube is open)
    for (const [name, steps] of [['zoom-in', -1], ['zoom-out', 1]])
      Main.wm.addKeybinding(name, S, Meta.KeyBindingFlags.NONE, Shell.ActionMode.NORMAL,
        () => { if (this.scene.isOpen) this.scene.zoomBy(steps); });
    Main.wm.addKeybinding('cancel-cube', S, Meta.KeyBindingFlags.NONE, Shell.ActionMode.NORMAL,
      () => { if (this.scene.isOpen) this.scene.cancel(); });

    // GNOME's own workspace shortcuts get new handlers; `orig` is GNOME's switcher for the cases
    // we do not take over. While the cube is open they turn it, which is also what makes the
    // rotation endless: GNOME stops at the last workspace, the cube keeps turning (FR-9, FR-10).
    const orig = Main.wm._showWorkspaceSwitcher.bind(Main.wm);
    this._origSwitcher = orig;
    const modes = Shell.ActionMode.NORMAL | Shell.ActionMode.OVERVIEW;
    for (const [name, dir] of [['switch-to-workspace-left', -1], ['switch-to-workspace-right', 1]])
      Main.wm.setCustomKeybindingHandler(name, modes, (display, window, event, binding) =>
        this._leftRight(dir, orig, [display, window, event, binding]));
    // Ctrl+Alt+Up / Down are "workspace up / down"; workspaces are horizontal, so while the cube
    // is open they tilt it to look at the top and the bottom instead.
    for (const [name, deg] of [['switch-to-workspace-up', 45], ['switch-to-workspace-down', -45]])
      Main.wm.setCustomKeybindingHandler(name, modes, (display, window, event, binding) => {
        if (this.scene?.isOpen && !this.scene.transitioning) this.scene.tiltBy(deg);
        else orig(display, window, event, binding);
      });
    // Move a window with the workspace shortcuts: along the monitor's workspaces with separate
    // workspaces, wrapping while the cube is open (FR-15)
    for (const [name, dir] of [['move-to-workspace-left', -1], ['move-to-workspace-right', 1]])
      Main.wm.setCustomKeybindingHandler(name, modes, (display, window, event, binding) => {
        if (this.sets?.active && !this.scene?.isOpen && window && this.sets.moveWindow(window, dir)) return;
        if (this.scene?.isOpen && window && !window.is_always_on_all_workspaces()) {
          this.scene.focusViewAtPointer();
          this.scene.moveWindowToNeighbour(window, dir);
        } else orig(display, window, event, binding);
      });
    // Other code calls GNOME's workspace switcher directly: dash-to-panel scrolls through
    // workspaces on its panel with `Main.wm._showWorkspaceSwitcher(display, 0, event, {get_name: 'switch---left'})`.
    // Left and right go through the same logic as the shortcuts.
    this._origShowSwitcher = Main.wm._showWorkspaceSwitcher;
    this._ownShowSwitcher = Object.hasOwn(Main.wm, '_showWorkspaceSwitcher');
    Main.wm._showWorkspaceSwitcher = (display, window, event, binding) => {
      const m = /^switch(?:---|-to-workspace-)(left|right)$/.exec(binding?.get_name?.() ?? '');   // not move-to-workspace-*
      if (m) this._leftRight(m[1] === 'left' ? -1 : 1, orig, [display, window, event, binding]);
      else orig(display, window, event, binding);
    };
  }

  _uninstallShortcuts() {
    for (const name of ['toggle-cube', 'zoom-in', 'zoom-out', 'cancel-cube']) Main.wm.removeKeybinding(name);
    if (this._origShowSwitcher) {
      if (this._ownShowSwitcher) Main.wm._showWorkspaceSwitcher = this._origShowSwitcher;
      else delete Main.wm._showWorkspaceSwitcher;
    }
    this._origShowSwitcher = null;
    const modes = Shell.ActionMode.NORMAL | Shell.ActionMode.OVERVIEW;
    for (const name of ['switch-to-workspace-left', 'switch-to-workspace-right', 'switch-to-workspace-up',
      'switch-to-workspace-down', 'move-to-workspace-left', 'move-to-workspace-right'])
      Main.wm.setCustomKeybindingHandler(name, modes, this._origSwitcher);
  }

  // ---- the cube cannot survive these: close it at once, without animation (FR-40) -----------

  _installGuards() {
    this._sessionId = Main.sessionMode.connect('updated', () => {
      if (Main.sessionMode.isLocked) this.exit({animate: false});
    });
    this._monitorsId = Main.layoutManager.connect('monitors-changed', () => this.exit({animate: false}));
    this._overviewId = Main.overview.connect('showing', () => this.exit({animate: false}));
  }

  _uninstallGuards() {
    if (this._sessionId) Main.sessionMode.disconnect(this._sessionId);
    if (this._monitorsId) Main.layoutManager.disconnect(this._monitorsId);
    if (this._overviewId) Main.overview.disconnect(this._overviewId);
    this._sessionId = this._monitorsId = this._overviewId = 0;
  }

  // ---- workspace switches play as a cube flight instead of GNOME's slide ---------------------

  // animateSwitch is only called when GNOME decided to animate (not in the Overview).
  _installSwitchAnimation() {
    const anim = Main.wm._workspaceAnimation;
    this._origAnimateSwitch = anim.animateSwitch;
    const ext = this;
    anim.animateSwitch = function (from, to, direction, onComplete) {
      if (ext.sets?.active) { onComplete(); return; }       // separate workspaces: flights are played per monitor, no slide of the screen
      if (ext._canAnimateSwitch() && ext.scene.playSwitch(from, to, onComplete)) return;
      return ext._origAnimateSwitch.call(this, from, to, direction, onComplete);
    };
  }

  _uninstallSwitchAnimation() {
    if (this._origAnimateSwitch) Main.wm._workspaceAnimation.animateSwitch = this._origAnimateSwitch;
    this._origAnimateSwitch = null;
  }

  // ---- the mouse gesture from the plain desktop ----------------------------------------------

  // The drag keys held while the cube is closed: a press opens the cube and carries on as a drag.
  _installGate() {
    this._gate = new Clutter.Actor({name: 'cube3d-gate', reactive: true, visible: false});
    Main.uiGroup.add_child(this._gate);
    this._gateHeld = 0;
    this._gate.connect('button-press-event', (a, e) => this._gatePress(e));
    this._gatePollId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 50, () => { this._gatePoll(); return GLib.SOURCE_CONTINUE; });
  }

  _uninstallGate() {
    if (this._gatePollId) GLib.source_remove(this._gatePollId);
    this._gatePollId = 0;
    this._gate?.destroy();
    this._gate = null;
  }

  // ---- separate workspaces for each monitor ---------------------------------------------------

  // The module is imported with a fresh version number like the others, so that a reload picks up edits.
  _setupSets() {
    this.sets = new this._WorkspaceSets(this._settings, msg => Main.notify(this.gettext('Cube3D'), msg));
    this.scene.sets = this.sets;
    this._overviewFilter = new this._OverviewFilter(this.sets);   // the Overview shows each monitor's own workspaces
    this._overviewFilter.install();
    this._setsSettingIds = [
      this._settings.connect('changed::separate-workspaces', () => {
        if (this._settings.get_boolean('separate-workspaces')) this.sets.start();
        else this.sets.stop({restoreSettings: true});
      }),
      this._settings.connect('changed::workspaces-per-monitor', () => { if (this.sets.active) this.sets.start(); }),
    ];
    this.sets.onExternalSwitch = (k, from, to) => this._setsFlight(k, from, to);
    this.sets.start();
  }

  // Left and right: the cube turns while it is open, each monitor switches inside its own workspaces
  // with separate workspaces, otherwise GNOME switches (and wraps round, which GNOME does not).
  _leftRight(dir, orig, args) {
    if (this.sets?.active && (!this.scene?.isOpen || this.scene.transitioning)) { this._setsSwitch(dir); return; }
    if (this.scene?.isOpen && !this.scene.transitioning) { this.scene.focusViewAtPointer(); this.scene.rotateBy(dir); return; }
    // closed cube: GNOME stops at the ends, wrap round instead (endless, like the cube)
    const wm = global.workspace_manager, n = wm.get_n_workspaces(), cur = wm.get_active_workspace_index();
    const wrap = this._settings.get_boolean('wrap-switching') && n > 1 && cur + dir === (dir < 0 ? -1 : n);
    const to = wrap ? (dir < 0 ? n - 1 : 0) : cur + dir;
    // with the flight: the cube appears on the old workspace first and the switch happens under it, so
    // that panels which follow the workspace (dash-to-panel's window list) change at the same time
    if (to >= 0 && to < n && !this.scene?.isOpen && this._canAnimateSwitch() &&
        this.scene.playSwitch(cur, to, () => {})) {
      this._afterFirstFrame(() => wm.get_workspace_by_index(to).activate(global.get_current_time()));
      return;
    }
    if (wrap) { wm.get_workspace_by_index(to).activate(global.get_current_time()); return; }
    orig(...args);
  }

  // Run fn once the next frame is on screen (the cube's first frame); at the latest after 300 ms.
  _afterFirstFrame(fn) {
    this._cancelFirstFrame();
    const p = this._firstFrame = {paint: 0, timer: 0, idle: 0};
    const run = () => {
      if (p.paint) global.stage.disconnect(p.paint);
      if (p.timer) GLib.source_remove(p.timer);
      p.paint = p.timer = 0;
      p.idle = GLib.idle_add(GLib.PRIORITY_HIGH, () => { p.idle = 0; fn(); return GLib.SOURCE_REMOVE; });
    };
    p.paint = global.stage.connect('after-paint', run);
    p.timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 300, () => { p.timer = 0; run(); return GLib.SOURCE_REMOVE; });
  }

  _cancelFirstFrame() {
    const p = this._firstFrame;
    if (!p) return;
    if (p.paint) global.stage.disconnect(p.paint);
    if (p.timer) GLib.source_remove(p.timer);
    if (p.idle) GLib.source_remove(p.idle);
    this._firstFrame = null;
  }

  // The workspace shortcut with separate workspaces per monitor: the monitor under the pointer
  // switches inside its own workspaces, as a cube flight on that monitor only.
  _setsSwitch(dir) {
    const sets = this.sets;
    const k = sets.slotAtPointer();
    const own = sets.owned(k);
    const from = sets.current(k);
    const to = own[(own.indexOf(from) + dir + own.length) % own.length];
    if (to === from) return;
    // a new flight: the cube appears on the old workspace and the switch happens under it (see _leftRight)
    if (!this.scene?.transitioning && this._setsFlightOk(k) &&
        this.scene.playSwitch(from, to, () => {}, {monitor: sets.monitorOfSlot(k)})) {
      this._afterFirstFrame(() => sets.setCurrent(k, to));
      return;
    }
    sets.setCurrent(k, to);
    this._setsFlight(k, from, to);
  }

  // The cube flight of a workspace switch on one monitor (also for switches made by GNOME itself:
  // Super+number, the panel, scrolling on the panel). A switch during a flight on the same monitor
  // carries on from where the flight is.
  _setsFlight(k, from, to) {
    if (!this._setsFlightOk(k)) return;
    this.scene.playSwitch(from, to, () => {}, {monitor: this.sets.monitorOfSlot(k)});
  }

  // may monitor slot k play a flight now (or carry on with the one it is playing)
  _setsFlightOk(k) {
    const sets = this.sets;
    const flying = this.scene?.transitioning;
    return sets.owned(k).length > 1 && !!this.scene && this._settings.get_boolean('animate-switching') &&
      St.Settings.get().enable_animations && (flying ? this.scene.flightMonitor === sets.monitorOfSlot(k) : this._blocker() === null);
  }

  _canAnimateSwitch() {
    if (!this.scene || !this._settings.get_boolean('animate-switching')) return false;
    if (!St.Settings.get().enable_animations) return false;
    if (this.scene.transitioning) return true;
    return !this.scene.isOpen && this._blocker() === null;
  }

  // Closed cube, drag keys held for a moment: put a transparent gate over the screen so that the
  // press can be taken (a click on a Wayland window never reaches the stage otherwise).
  _gatePoll() {
    const mask = this._CubeInput.parseMods(this._settings.get_string('drag-modifier'));
    const [, , mods] = global.get_pointer();
    const held = mask !== 0 && (mods & mask) === mask;
    this._gateHeld = held ? this._gateHeld + 1 : 0;
    const want = this._gateHeld >= 2 && this.scene && !this.scene.isOpen && this._blocker() === null;
    if (want === this._gate.visible) return;
    if (want) {
      this._gate.set_size(global.stage.width, global.stage.height);
      this._gate.show();
      Main.uiGroup.set_child_above_sibling(this._gate, null);
    } else this._gate.hide();
  }

  _gatePress(event) {
    if (event.get_button() !== 1) return Clutter.EVENT_PROPAGATE;
    this._gate.hide();
    // The cube stays as close to the screen as it can be (1:1, no zoom-out): the drag turns the
    // desktop like the cube of Compiz did, and the cube closes again when the button is released.
    this.enter({animate: false, zoom: 0, pitch: 0, transient: true});
    if (!this.scene.isOpen) return Clutter.EVENT_STOP;
    this.scene._exitAfter = true;                    // close once it has snapped to a face
    this._input?.continueDragFromPointer();
    return Clutter.EVENT_STOP;
  }

  toggle() {
    if (this.scene.isOpen) this.exit(); else this.enter();
  }

  // Reasons not to open, shown once per session as a notification
  _blocker() {
    const dc = Main.extensionManager.lookup(DESKTOP_CUBE);
    if (dc && dc.state === EXTENSION_ACTIVE)
      return ['desktop-cube', this.gettext('Cube3D cannot run together with the Desktop Cube extension. Disable Desktop Cube first.')];
    if (Main.sessionMode.isLocked || Main.overview.visible) return ['busy', null];
    return null;
  }

  enter(opts) {
    if (this.scene.isOpen) return;
    const why = this._blocker();
    if (why) {
      const [key, message] = why;
      if (message && !this._warned.has(key)) {
        this._warned.add(key);
        Main.notify(this.gettext('Cube3D'), message);
      }
      return;
    }
    this.scene.enter(opts);
    if (!this.scene.isOpen) return;
    this._input ??= new this._CubeInput(this.scene);
  }

  exit(opts) {
    this.scene?.exit(opts);                          // the input layer is released by onClosed
  }
}
