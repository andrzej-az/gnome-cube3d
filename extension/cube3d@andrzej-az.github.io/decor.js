// SPDX-License-Identifier: GPL-2.0-or-later
// The backdrop and the top and bottom of the cube, and the pictures they use. Mixed into CubeScene by boot.js.
import Cairo from 'cairo';
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import GdkPixbuf from 'gi://GdkPixbuf';
import Gio from 'gi://Gio';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

// "rgb(r,g,b)", "rgba(r,g,b,a)" or "#rrggbb" -> [r, g, b, a] in 0..1
function parseColor(str, fallback = [0.06, 0.08, 0.1, 1]) {
  let m = /rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/.exec(str ?? '');
  if (m) return [m[1] / 255, m[2] / 255, m[3] / 255, m[4] === undefined ? 1 : +m[4]];
  m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(str ?? '');
  if (m) return [parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255, 1];
  return fallback;
}

// scale an image (a cairo surface) to cover w x h, centred
function paintCover(cr, img, w, h) {
  const iw = img.getWidth(), ih = img.getHeight();
  const s = Math.max(w / iw, h / ih);
  cr.save();
  cr.translate((w - iw * s) / 2, (h - ih * s) / 2);
  cr.scale(s, s);
  cr.setSourceSurface(img, 0, 0);
  cr.paint();
  cr.restore();
}

export const DecorMixin = {
  // --- backdrop and caps ---------------------------------------------------------------------

  // Pictures as cairo surfaces, kept between openings of the cube (decoding a large wallpaper took a
  // noticeable part of a second); the key includes the modification time so a changed file reloads.
  // GdkPixbuf decodes any format and scales the picture down to at most 2048 px; cairo then loads it
  // from a PNG copy in the cache folder (GNOME Shell extensions may not use Gdk to hand it over).
  _image(path) {
    if (!path) return null;
    let key = path;
    try {
      const info = Gio.File.new_for_path(path).query_info('time::modified', Gio.FileQueryInfoFlags.NONE, null);
      key = `${path}@${info.get_attribute_uint64('time::modified')}`;
    } catch (_e) { return null; }                      // missing file
    this._images ??= new Map();
    if (!this._images.has(key)) {
      let img = null;
      try {
        const dir = GLib.build_filenamev([GLib.get_user_cache_dir(), 'cube3d']);
        GLib.mkdir_with_parents(dir, 0o700);
        const png = GLib.build_filenamev([dir, `${GLib.compute_checksum_for_string(GLib.ChecksumType.SHA1, key, -1)}.png`]);
        if (!GLib.file_test(png, GLib.FileTest.EXISTS))
          GdkPixbuf.Pixbuf.new_from_file_at_scale(path, 2048, 2048, true).savev(png, 'png', [], []);
        img = Cairo.ImageSurface.createFromPNG(png);
      } catch (e) { logError(e, `cube3d image ${path}`); }
      if (this._images.size > 4) this._images.clear();
      this._images.set(key, img);
    }
    return this._images.get(key);
  },

  // Decode the pictures the cube will want, ahead of the first opening.
  preload() {
    const S = this._settings;
    this._wallpaperImage();
    this._image(S.get_string('cap-image'));
    this._image(S.get_string('backdrop-image'));
  },

  // The desktop wallpaper as an image: the current picture (dark variant when GNOME is dark), also
  // from a dynamic-wallpaper XML (its first file). Null when there is none we can read.
  _wallpaperImage() {
    try {
      const bg = new Gio.Settings({schema_id: 'org.gnome.desktop.background'});
      const dark = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).get_string('color-scheme') === 'prefer-dark';
      let uri = dark ? bg.get_string('picture-uri-dark') : '';
      if (!uri) uri = bg.get_string('picture-uri');
      let path = Gio.File.new_for_uri(uri).get_path();
      if (path?.endsWith('.xml')) {
        const [ok, bytes] = GLib.file_get_contents(path);
        const m = ok ? /<file[^>]*>\s*([^<\s][^<]*?)\s*<\/file>/.exec(new TextDecoder().decode(bytes)) : null;
        path = m ? m[1] : null;
      }
      return path ? this._image(path) : null;
    } catch (e) { logError(e, 'cube3d wallpaper'); return null; }
  },

  // The backdrop (what the cube is drawn on) and the top and bottom of every cube. Called when the
  // cube opens, when the workspace count changes and when one of these settings changes.
  _buildDecor() {
    if (!this._root) return;
    const S = this._settings;
    for (const v of this._views) {
      v.backdrop?.destroy(); v.backdrop = null;
      for (const c of v.caps ?? []) c.destroy();
      v.caps = []; v.capTris = {};
    }
    const mode = S.get_string('backdrop-mode');
    if (mode !== 'wallpaper') {
      const bdImg = mode === 'image' ? this._image(S.get_string('backdrop-image')) : null;
      const bdCol = parseColor(S.get_string('backdrop-color'));
      for (const v of this._views) {
        const {mon} = v;
        const a = new St.DrawingArea({x: mon.x, y: mon.y, width: mon.width, height: mon.height});
        a.connect('repaint', area => {
          const cr = area.get_context();
          const [w, h] = area.get_surface_size();
          cr.setSourceRGBA(...bdCol); cr.paint();
          if (bdImg) paintCover(cr, bdImg, w, h);
          cr.$dispose();
        });
        v.backdrop = a;
        v.host.insert_child_below(a, v.tilt);
      }
    }
    // The caps are many large 3D surfaces. Creating them and painting them for the first time inside
    // the opening animation showed up as a flicker on the traced two-monitor setup. They are created
    // before the first frame and sit invisible-but-painted (opacity 1) for a few frames while the
    // cube is still flat; only then does the animation start, and each cap is faded in when the
    // camera passes its plane.
    for (const v of this._views) { for (const c of v.caps ?? []) c.destroy(); v.caps = []; v.capTris = {}; }
    this._buildCaps();
    this._warmCaps();
  },

  // Let the freshly built caps be painted a few times (textures uploaded) before anything moves.
  _warmCaps() {
    this._capsWarm = true;
    if (this._warmId) global.stage.disconnect(this._warmId);
    let frames = 0;
    const st = global.stage;
    const id = st.connect('after-paint', () => {
      if (++frames < 2) return;
      st.disconnect(id);
      this._warmId = 0;
      this._capsWarm = false;
      for (const v of this._views) for (const t of [...(v.capTris?.top ?? []), ...(v.capTris?.bottom ?? [])])
        if (!t._capShown) t.visible = false;                  // not needed now: do not paint it every frame
      const cbs = this._warmCbs ?? [];
      this._warmCbs = [];
      for (const cb of cbs) cb();
    });
    this._warmId = id;
    st.queue_redraw();
  },

  _afterWarm(cb) {
    if (!this._capsWarm && !this._warmId) cb();
    else (this._warmCbs ??= []).push(cb);
  },

  _buildCaps() {
    const S = this._settings;
    for (const v of this._views) {
      for (const c of v.caps ?? []) c.destroy();
      v.caps = []; v.capTris = {};
    }
    if (!S.get_boolean('caps-enabled')) return;
    const capMode = S.get_string('cap-mode');
    const image = capMode === 'wallpaper' ? this._wallpaperImage()
      : capMode === 'image' ? this._image(S.get_string('cap-image')) : null;
    const style = {
      image,
      color: parseColor(S.get_string('cap-color'), [0.17, 0.2, 0.27, 1]),
      k: image ? 2 : 8,                              // a plain colour needs no resolution: draw small, Clutter scales it up
    };
    for (const v of this._views) {
      v.capTris.top = [];
      v.capTris.bottom = [];
      for (const top of [true, false])
        for (let j = 0; j < v.geom.F; j++) this._addCapTriangle(v, j, top, style);
    }
    this._updateCaps();
  },

  // Each cap is F triangles that share the cube axis. Triangle j hangs on the top (or bottom) edge
  // of face j and is folded back by 90 degrees, so it lines up with the faces exactly.
  _addCapTriangle(view, j, top, {image, color, k}) {
    const {mon, geom} = view;
    const {F, theta, apothem} = geom;
    const w = Math.ceil(mon.width / k), h = Math.ceil(apothem / k);
    const R = mon.width / (2 * Math.sin(Math.PI / F)) / k;
    const wrap = this._mk(geom, `cube3d-cap-${j}`);
    wrap.rotation_angle_y = j * theta;
    const a = new St.DrawingArea({
      width: w, height: h, x: mon.x + mon.width / 2 - w / 2, y: top ? mon.y - h : mon.y + mon.height,
    });
    a.connect('repaint', area => {
      const cr = area.get_context();
      // triangle: base on the face edge, apex on the axis
      if (top) { cr.moveTo(0, h); cr.lineTo(w, h); cr.lineTo(w / 2, 0); }
      else { cr.moveTo(0, 0); cr.lineTo(w, 0); cr.lineTo(w / 2, h); }
      cr.closePath();
      cr.setSourceRGBA(...color);
      cr.fillPreserve();
      cr.setLineWidth(2 / k);                           // covers the hairline between neighbouring triangles
      cr.strokePreserve();
      cr.clip();
      if (image) {
        // the image covers the whole cap; this triangle sees its own part of it
        cr.translate(w / 2, top ? 0 : h);
        cr.rotate((top ? -1 : 1) * j * theta * Math.PI / 180);
        cr.translate(-R, -R);
        paintCover(cr, image, 2 * R, 2 * R);
      }
      cr.$dispose();
    });
    // Hidden is opacity 1, not invisible: Clutter then paints (and uploads) the texture while
    // nobody can see it, so the first visible frame is not the first paint. _updateCaps fades it in.
    a.opacity = 1;
    a.set_pivot_point(0.5, top ? 1 : 0);
    // Clutter scales after it rotates: the card is folded flat, so its height lies along z
    a.scale_x = a.scale_z = k;
    wrap.add_child(a);
    view.root.insert_child_at_index(wrap, 0);
    a.rotation_angle_x = this._fold(top);
    view.caps.push(wrap);
    view.capTris[top ? 'top' : 'bottom'].push(a);
  },

  // Which way is "fold back, away from the viewer" for a card hinged at its bottom (top cap) or at
  // its top edge (bottom cap)? Measured once on a probe: the free edge must come out narrower.
  _fold(top) {
    this._foldDirs ??= {};
    if (this._foldDirs[top] === undefined) {
      const probe = new Clutter.Actor({x: 600, y: 300, width: 200, height: 200});
      Main.uiGroup.add_child(probe);
      probe.set_pivot_point(0.5, top ? 1 : 0);
      probe.rotation_angle_x = -90;
      const q = probe.get_abs_allocation_vertices();                    // top-left, top-right, bottom-left, bottom-right
      const [freeL, freeR, hingeL, hingeR] = top ? [q[0], q[1], q[2], q[3]] : [q[2], q[3], q[0], q[1]];
      this._foldDirs[top] = Math.abs(freeR.x - freeL.x) <= Math.abs(hingeR.x - hingeL.x) ? -90 : 90;
      probe.destroy();
    }
    return this._foldDirs[top];
  },

  // The cube is hollow as far as Clutter is concerned: show a cap only while the camera is outside
  // of it on that side. The camera sits on the axis at distance D + apothem + zoom from the cube
  // centre (the shear of the view puts it level with the monitor centre); tilting by `a` moves it
  // to height L*sin(a) in the cube's own frame, and a cap is seen from outside when that height is
  // beyond the cap plane (half the monitor height). No actor is read, so hidden caps cost nothing.
  _updateCaps() {
    for (const v of this._views) {
      if (!v.capTris?.top?.length) continue;
      const L = v.geom.cameraDistance + v.geom.apothem + this._zoom * v.zoomScale;
      const y = L * Math.sin(v.tilt.rotation_angle_x * Math.PI / 180);
      const half = v.mon.height / 2;
      for (const [name, show] of [['top', y < -half], ['bottom', y > half]]) {
        for (const t of v.capTris[name]) {
          if (t._capShown === show) continue;
          t._capShown = show;
          t.remove_all_transitions();
          if (show) t.visible = true;
          const ms = this._ms(show ? 160 : 60);
          const hide = () => { if (!t._capShown && !this._capsWarm) t.visible = false; };
          if (ms > 0) t.ease({opacity: show ? 255 : 1, duration: ms, mode: Clutter.AnimationMode.EASE_OUT_QUAD, onStopped: show ? null : hide});
          else { t.opacity = show ? 255 : 1; if (!show) hide(); }
        }
      }
    }
  },
};
