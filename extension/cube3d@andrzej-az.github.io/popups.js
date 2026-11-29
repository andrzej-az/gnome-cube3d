// SPDX-License-Identifier: GPL-2.0-or-later
// Popups on the cube's face. While the cube is still, the real panels are drawn on the front face
// (windows.js, _putOnFace); everything that opens from them (GNOME's menus, ArcMenu, dash-to-panel's
// previews, tooltips, notifications, OSDs) is put on the face too, transformed like the face, so it
// is drawn inside the cube and clicked there (Clutter's 3D pick).
//
// Popups position themselves from the panel's on-screen geometry, which is the face's while the panel
// is on it. So while anything is on a face, JavaScript asking an actor of the panel or of a popup where
// it is on screen (get_transformed_position/size/extents, get_abs_allocation_vertices) gets the flat
// answer: menus are laid out for the flat screen and then shown on the face. Mutter's own drawing and
// picking use the real transformation. Mixed into CubeScene by boot.js.
import Clutter from 'gi://Clutter';
import Graphene from 'gi://Graphene';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const ORIG = {};                 // Clutter.Actor.prototype methods replaced while something is on a face
let SCENE = null;                // the scene whose faces carry them

const T = (x, y) => new Graphene.Matrix().init_translate(new Graphene.Point3D({x, y, z: 0}));

// children of the UI layer that stay where they are
function keepFlat(a, scene) {
  const lm = Main.layoutManager;
  if (a instanceof Clutter.Actor === false) return true;
  const n = a.constructor.name;
  if (n === 'Meta_WindowGroup' || n === 'Lightbox' || n === 'ScreenTransition') return true;
  if (a === lm.overviewGroup || a === lm.screenShieldGroup || a.name === 'screenshotUIGroup' || a.name === 'Dummy Cursor') return true;
  if ((a.name ?? '').startsWith('cube3d')) return true;
  if (scene._views.some(v => v.host === a)) return true;
  return false;
}

// Flat answers for the actors under a container on a face
function flatMatrix(actor) {
  const ui = Main.layoutManager.uiGroup;
  let m = new Graphene.Matrix().init_identity();
  for (let x = actor; x && x !== ui; x = x.get_parent()) {
    const flat = SCENE?._faceFlat?.get(x);
    if (flat) return m.multiply(flat());             // the container's own place on the flat screen
    m = m.multiply(x.get_transform());
  }
  return null;                                       // not on a face
}

function flatVertices(actor, m) {
  const b = actor.get_allocation_box();
  const w = b.x2 - b.x1, h = b.y2 - b.y1;
  return [[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => m.transform_point3d(new Graphene.Point3D({x, y, z: 0})));
}

function bbox(v) {
  const xs = v.map(p => p.x), ys = v.map(p => p.y);
  const x1 = Math.min(...xs), y1 = Math.min(...ys);
  return [x1, y1, Math.max(...xs) - x1, Math.max(...ys) - y1];
}

function installFlatAnswers() {
  if (ORIG.installed) return;
  const P = Clutter.Actor.prototype;
  for (const k of ['get_transformed_position', 'get_transformed_size', 'get_transformed_extents', 'get_abs_allocation_vertices'])
    ORIG[k] = P[k];
  P.get_abs_allocation_vertices = function () {
    const m = SCENE?._faceFlat?.size ? flatMatrix(this) : null;
    return m ? flatVertices(this, m) : ORIG.get_abs_allocation_vertices.call(this);
  };
  P.get_transformed_position = function () {
    const m = SCENE?._faceFlat?.size ? flatMatrix(this) : null;
    if (!m) return ORIG.get_transformed_position.call(this);
    const v = flatVertices(this, m);
    return [v[0].x, v[0].y];
  };
  P.get_transformed_size = function () {
    const m = SCENE?._faceFlat?.size ? flatMatrix(this) : null;
    if (!m) return ORIG.get_transformed_size.call(this);
    const [, , w, h] = bbox(flatVertices(this, m));
    return [w, h];
  };
  P.get_transformed_extents = function () {
    const m = SCENE?._faceFlat?.size ? flatMatrix(this) : null;
    if (!m) return ORIG.get_transformed_extents.call(this);
    const [x, y, w, h] = bbox(flatVertices(this, m));
    return new Graphene.Rect({origin: new Graphene.Point({x, y}), size: new Graphene.Size({width: w, height: h})});
  };
  ORIG.installed = true;
}

function uninstallFlatAnswers() {
  if (!ORIG.installed) return;
  const P = Clutter.Actor.prototype;
  for (const k of ['get_transformed_position', 'get_transformed_size', 'get_transformed_extents', 'get_abs_allocation_vertices'])
    P[k] = ORIG[k];
  ORIG.installed = false;
}

export const PopupsMixin = {
  // where an actor really is on screen (for tests: JavaScript otherwise gets the flat answer)
  _realVertices(a) {
    const f = ORIG.installed ? ORIG.get_abs_allocation_vertices : Clutter.Actor.prototype.get_abs_allocation_vertices;
    return f.call(a).map(p => [Math.round(p.x), Math.round(p.y)]);
  },

  // A container of the UI layer is on a face; flat() gives its flat place (its usual transformation).
  _faceAdd(top, flat) {
    this._faceFlat ??= new Map();
    this._faceFlat.set(top, flat);
    SCENE = this;
    installFlatAnswers();
  },

  // Everything goes back to its own place, the replaced methods too.
  _faceClear() {
    for (const [top] of this._faceFlat ?? []) top.set_transform(null);
    this._faceFlat = new Map();
    for (const [o, id] of this._popupIds ?? []) { try { o.disconnect(id); } catch (_e) { /* gone */ } }
    this._popupIds = [];
    if (SCENE === this) { SCENE = null; uninstallFlatAnswers(); }
  },

  // Put every popup of the UI layer on the face of its monitor's cube, and every popup that appears or
  // moves later too, until _faceClear.
  _popupsOnFace() {
    const ui = Main.layoutManager.uiGroup;
    this._popupIds ??= [];
    for (const a of ui.get_children()) this._popupOnFace(a);
    this._popupIds.push([ui, ui.connect('child-added', (u, a) => this._popupOnFace(a))]);
  },

  _popupOnFace(a) {
    if (keepFlat(a, this) || this._chromeMoved?.has(a)) return;   // the panels have their own placement
    const place = () => {
      if (!this._root || !this._chromeLive) return;
      const b = a.get_allocation_box();
      const cx = (b.x1 + b.x2) / 2, cy = (b.y1 + b.y2) / 2;
      const v = this._views.find(v => this._inMonitor(v.mon, cx, cy)) ?? this._views[0];
      const face = v?.faces[this._frontOf(v)];
      if (!face) return;
      // flat screen point -> the same point on the face: the face's local coordinates are flat ones.
      // Clutter applies a custom transformation around the actor's pivot point (popup frames put it at
      // the arrow for their open animation): take it out on both sides.
      const px = a.pivot_point.x * (b.x2 - b.x1), py = a.pivot_point.y * (b.y2 - b.y1);
      const M = T(px, py).multiply(T(b.x1, b.y1)).multiply(this._toStage(face.actor)).multiply(T(-b.x1, -b.y1)).multiply(T(-px, -py));
      if (!M.to_float().every(Number.isFinite)) return;
      a.set_transform(M);
    };
    if (!this._faceFlat?.has(a)) {
      this._faceAdd(a, () => { const b = a.get_allocation_box(); return T(b.x1, b.y1); });
      this._popupIds.push([a, a.connect('notify::allocation', place)]);
    }
    place();
  },
};
