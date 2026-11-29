// SPDX-License-Identifier: GPL-2.0-or-later
// Development loader: all code lives in modules that boot.js imports with a fresh stamp each time the
// extension is enabled, so ./reload.sh picks up edits without logging out (see README). The release
// build replaces this file with release/extension.js (static imports) and leaves boot.js out.
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

export default class Cube3D extends Extension {
  async enable() {
    const v = `?v=${Date.now()}`;
    const {boot} = await import(`./boot.js${v}`);
    this._impl = await boot(this, v);
    this._impl.enable();
    globalThis.__cube3d = this._impl;   // hook for the test harness (tests/), development only
  }

  disable() {
    delete globalThis.__cube3d;
    this._impl?.disable();
    this._impl = null;
  }
}
