// Thin loader: all code lives in modules that boot.js imports with a fresh stamp each time the
// extension is enabled, so ./reload.sh picks up edits without logging out (see README).
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

export default class Cube3D extends Extension {
  async enable() {
    const v = `?v=${Date.now()}`;
    const {boot} = await import(`./boot.js${v}`);
    this._impl = await boot(this, v);
    this._impl.enable();
  }

  disable() {
    this._impl?.disable();
    this._impl = null;
  }
}
