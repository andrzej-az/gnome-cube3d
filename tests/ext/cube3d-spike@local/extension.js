// M0 spike harness. Polls $M0_DIR/cmd.js, evaluates it (async), writes $M0_DIR/res.json.
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import Clutter from 'gi://Clutter';
import Shell from 'gi://Shell';
import Meta from 'gi://Meta';
import Graphene from 'gi://Graphene';
import St from 'gi://St';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const AsyncFunction = Object.getPrototypeOf(async function() {}).constructor;

export default class Spike extends Extension {
  enable() {
    this._dir = GLib.getenv('M0_DIR');
    if (!this._dir) return;
    this._seq = 0;
    const seat = global.stage.context.get_backend().get_default_seat();
    this._ptr = seat.create_virtual_device(Clutter.InputDeviceType.POINTER_DEVICE);
    this._kbd = seat.create_virtual_device(Clutter.InputDeviceType.KEYBOARD_DEVICE);
    const cmdFile = GLib.build_filenamev([this._dir, 'cmd.js']);
    this._src = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 150, () => {
      if (GLib.file_test(cmdFile, GLib.FileTest.EXISTS)) {
        const [, bytes] = GLib.file_get_contents(cmdFile);
        GLib.unlink(cmdFile);
        this._run(new TextDecoder().decode(bytes));
      }
      return GLib.SOURCE_CONTINUE;
    });
    this._write({ready: true});
  }

  disable() {
    if (this._src) GLib.source_remove(this._src);
    this._src = 0;
    this._ptr = this._kbd = null;
  }

  _write(obj) {
    const f = GLib.build_filenamev([this._dir, 'res.json']);
    GLib.file_set_contents(f, JSON.stringify({seq: ++this._seq, ...obj}));
  }

  async _run(src) {
    const ctx = {
      Gio, GLib, Clutter, Shell, Meta, Graphene, St, Main, global,
      ptr: this._ptr, kbd: this._kbd,
      sleep: ms => new Promise(r => GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => { r(); return GLib.SOURCE_REMOVE; })),
      us: () => GLib.get_monotonic_time(),
    };
    try {
      const fn = new AsyncFunction(...Object.keys(ctx), src);
      const out = await fn(...Object.values(ctx));
      this._write({ok: true, out});
    } catch (e) {
      this._write({ok: false, error: `${e}\n${e.stack}`});
    }
  }
}
