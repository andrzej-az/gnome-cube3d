// SPDX-License-Identifier: GPL-2.0-or-later
// Pointer input while the cube is open: drag to rotate (with inertia and snap), click on a face
// or on a window of another face to rotate to it (FR-26).
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

// "<Control><Alt>" -> Clutter modifier mask (0 = none / not understood)
const MODS = {
  control: Clutter.ModifierType.CONTROL_MASK, ctrl: Clutter.ModifierType.CONTROL_MASK,
  alt: Clutter.ModifierType.MOD1_MASK, shift: Clutter.ModifierType.SHIFT_MASK,
  super: Clutter.ModifierType.SUPER_MASK,
};
function parseMods(text) {
  let mask = 0;
  for (const m of (text ?? '').matchAll(/<([A-Za-z]+)>/g)) {
    const bit = MODS[m[1].toLowerCase()];
    if (!bit) return 0;
    mask |= bit;
  }
  return mask;
}

export class CubeInput {
  // "<Control><Alt>" -> modifier mask (0 = none or not understood); also used by the closed-cube gesture
  static parseMods(text) { return parseMods(text); }

  constructor(scene) {
    this._scene = scene;
    this._id = global.stage.connect('captured-event', (s, e) => this._onEvent(e));
    this._drag = null;

    // Hold the configured modifier keys and the left mouse button rotates the cube wherever the
    // pointer is, over windows too. Clicks on a Wayland window never reach the stage, so while the
    // keys are held a transparent shield is put over everything; it takes the press instead.
    this._shield = new Clutter.Actor({name: 'cube3d-shield', reactive: true, visible: false});
    Main.uiGroup.add_child(this._shield);
    const settings = scene.settings;
    this._mask = parseMods(settings.get_string('drag-modifier'));
    this._modId = settings.connect('changed::drag-modifier', () => { this._mask = parseMods(settings.get_string('drag-modifier')); });
    this._settings = settings;
    this._pollId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 40, () => { this._poll(); return GLib.SOURCE_CONTINUE; });
  }

  _poll() {
    const sc = this._scene;
    const [, , mods] = global.get_pointer();
    const want = this._mask !== 0 && sc.isOpen && !sc.busy && (mods & this._mask) === this._mask;
    if (want === this._shield.visible) return;
    if (want) {
      this._shield.set_size(global.stage.width, global.stage.height);
      this._shield.show();
      Main.uiGroup.set_child_above_sibling(this._shield, null);
    } else if (!this._drag) this._shield.hide();
  }

  destroy() {
    if (this._pollId) GLib.source_remove(this._pollId);
    this._pollId = 0;
    if (this._pollIdleId) GLib.source_remove(this._pollIdleId);
    this._pollIdleId = 0;
    if (this._modId) this._settings.disconnect(this._modId);
    this._modId = 0;
    this._shield?.destroy();
    this._shield = null;
    this._endDrag();
    if (this._id) global.stage.disconnect(this._id);
    this._id = 0;
    this._drag = null;
  }

  // Walk up from the event source: which face contains it, and is a real window in between?
  _locate(src) {
    if (src === this._shield || this._scene.catchers.includes(src)) return {face: null, onWindow: false};
    // the real wallpaper around the cube counts as empty space
    if (src instanceof Meta.BackgroundActor || src instanceof Meta.BackgroundGroup)
      return {face: null, onWindow: false};
    let onWindow = false;
    for (let a = src; a; a = a.get_parent()) {
      if (a instanceof Meta.WindowActor) onWindow = true;
      const f = this._scene.faces.find(f => f.actor === a);
      if (f) return {face: f, onWindow};
      if (this._scene.roots.includes(a)) return {face: null, onWindow};
    }
    return null;                                   // not part of the cube (notifications etc.)
  }

  // Topmost real window of a face under a stage point (uses the actor's projective transform).
  _windowAt(face, x, y) {
    const kids = face.layer.get_children();
    for (let n = kids.length - 1; n >= 0; n--) {
      const a = kids[n];
      if (!(a instanceof Meta.WindowActor) || !a.visible) continue;
      const [ok, lx, ly] = a.transform_stage_point(x, y);
      if (ok && lx >= 0 && ly >= 0 && lx < a.width && ly < a.height) return a;
    }
    return null;
  }

  _onEvent(event) {
    const sc = this._scene;
    if (!sc.isOpen || sc.busy) return Clutter.EVENT_PROPAGATE;
    const t = event.type();


    if (t === Clutter.EventType.BUTTON_PRESS || t === Clutter.EventType.SCROLL) {
      const [ex, ey] = event.get_coords();
      if (!this._drag && !sc.containsPoint(ex, ey)) return Clutter.EVENT_PROPAGATE;   // another monitor
    }
    if (t === Clutter.EventType.BUTTON_PRESS && event.get_button() === 1) {
      const loc = this._locate(global.stage.get_event_actor(event));
      if (!loc) return Clutter.EVENT_PROPAGATE;
      if (loc.onWindow) return Clutter.EVENT_PROPAGATE;     // front-face window: normal click
      if (loc.face && !sc.isLiveFace(loc.face)) {
        // side face: windows are hidden from picking, find the one under the pointer ourselves
        const [px, py] = event.get_coords();
        const win = this._windowAt(loc.face, px, py);
        if (win) {
          sc.focusView(loc.face.view);                 // independent cubes: this cube becomes the focus cube
          sc.rotateToFaceIndex(loc.face.index);
          win.meta_window.activate(global.get_current_time());
          return Clutter.EVENT_STOP;
        }
      }
      const [x, y] = event.get_coords();
      this._beginDrag(x, y, event.get_time(), loc.face);
      return Clutter.EVENT_STOP;
    }

    if (t === Clutter.EventType.SCROLL) return this._scroll(event);
    if (t === Clutter.EventType.TOUCHPAD_PINCH) return this._pinch(event);
    return Clutter.EVENT_PROPAGATE;
  }

  // Start a rotation drag with the left button already down at (x, y).
  _beginDrag(x, y, time, face) {
    const sc = this._scene;
    sc.focusView(sc.viewAt(x, y));                   // independent cubes: the cube under the pointer turns
    sc.stopAnimation();
    sc._dragging = true;                             // the real panels give way to their copies
    sc._updateChromeLive();
    this._drag = {x, y, mon: sc.monitorAt(x, y), startYaw: sc.yaw, startPitch: sc.pitch, moved: false, face,
                  samples: [[time, sc.yaw]]};
    // A Clutter grab keeps motion and release flowing to the cube root even while the faces
    // under the pointer change visibility and order during the rotation (without it the release
    // was lost, see section 15).
    // (a grab only delivers to a reactive actor: the flat catcher of the monitor, not the root)
    this._grabActor = sc.catcherAt(x, y);
    this._grab = global.stage.grab(this._grabActor);
    this._ids = [
      this._grabActor.connect('motion-event', (a, e) => this._motion(e)),
      this._grabActor.connect('button-release-event', (a, e) => this._release(e)),
    ];
  }

  // For the gesture that opened the cube: the button is still held, carry on as a drag from here.
  continueDragFromPointer() {
    const sc = this._scene;
    if (!sc.isOpen || sc.busy || this._drag) return false;
    const [x, y] = global.get_pointer();
    this._beginDrag(x, y, global.get_current_time(), null);
    return true;
  }

  _endDrag() {
    if (this._scene._dragging) { this._scene._dragging = false; this._scene._updateChromeLive(); }
    if (this._shield && this._shield.visible && !this._pollIdleId)
      this._pollIdleId = GLib.idle_add(GLib.PRIORITY_DEFAULT, () => { this._pollIdleId = 0; this._poll(); return GLib.SOURCE_REMOVE; });
    for (const id of this._ids ?? []) { try { this._grabActor?.disconnect(id); } catch (_e) { /* gone */ } }
    this._grabActor = null;
    this._ids = null;
    this._grab?.dismiss();
    this._grab = null;
    this._drag = null;
  }

  _motion(event) {
    const d = this._drag, sc = this._scene;
    if (!d) return Clutter.EVENT_PROPAGATE;
    const [x, y] = event.get_coords();
    const dx = x - d.x, dy = y - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 4) return Clutter.EVENT_STOP;
    d.moved = true;
    // dragging half a monitor width turns the cube by one face, a full monitor height tilts 90 degrees
    sc.yaw = d.startYaw - dx * (2 * sc.theta / d.mon.width);
    sc.setPitch(d.startPitch + dy * (90 / d.mon.height));
    d.samples.push([event.get_time(), sc.yaw]);
    if (d.samples.length > 12) d.samples.shift();
    return Clutter.EVENT_STOP;
  }

  _release(event) {
    const d = this._drag, sc = this._scene;
    if (!d || event.get_button() !== 1) return Clutter.EVENT_PROPAGATE;
    this._endDrag();
    if (!d.moved) {
      if (d.face) sc.rotateToFaceIndex(d.face.index);        // click on empty face area
      else sc.rotateToFaceNumber(sc.currentFace);
      return Clutter.EVENT_STOP;
    }
    const now = event.get_time();
    const recent = d.samples.filter(s => now - s[0] <= 120);
    let v = 0;
    if (recent.length >= 2) {
      const a = recent[0], b = recent[recent.length - 1];
      if (b[0] > a[0]) v = (b[1] - a[1]) / ((b[0] - a[0]) / 1000);
    }
    sc.flingTo(sc.yaw, v);
    sc.releasePitch();
    return Clutter.EVENT_STOP;
  }

  // Wheel and touchpad pinch zoom the cube (move it away and back). Over windows of the front
  // face the events belong to the app (Mutter hands them straight to the client).
  _scroll(event) {
    const sc = this._scene;
    if (!this._locate(global.stage.get_event_actor(event))) return Clutter.EVENT_PROPAGATE;
    let steps = 0;
    switch (event.get_scroll_direction()) {
      case Clutter.ScrollDirection.UP: steps = -1; break;       // wheel up = closer
      case Clutter.ScrollDirection.DOWN: steps = 1; break;
      case Clutter.ScrollDirection.SMOOTH: {
        const [, dy] = event.get_scroll_delta();
        this._smooth = (this._smooth ?? 0) + dy;
        steps = Math.trunc(this._smooth);
        this._smooth -= steps;
        break;
      }
      default: return Clutter.EVENT_PROPAGATE;
    }
    if (steps) sc.zoomBy(steps);
    return Clutter.EVENT_STOP;
  }

  _pinch(event) {
    const sc = this._scene;
    try {
      const phase = event.get_gesture_phase();
      if (phase === Clutter.TouchpadGesturePhase.BEGIN) {
        this._pinchStart = sc.zoom;
      } else if (phase === Clutter.TouchpadGesturePhase.UPDATE && this._pinchStart !== undefined) {
        // fingers apart (scale > 1) = cube comes closer
        const scale = Math.max(0.2, event.get_gesture_pinch_scale());
        sc.zoomImmediate((this._pinchStart + 1) / scale - 1);
      } else {
        this._pinchStart = undefined;
      }
    } catch (e) { logError(e, 'cube3d pinch'); }
    return Clutter.EVENT_STOP;
  }
}
