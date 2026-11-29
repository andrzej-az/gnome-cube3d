// SPDX-License-Identifier: GPL-2.0-or-later
// Cube3D: a Compiz-style desktop cube for GNOME Shell.
//
// The scene (CubeScene) is assembled from cube.js and the parts in views.js, decor.js, windows.js,
// drag.js and popups.js; impl.js wires it into GNOME Shell (shortcuts, workspace switching, the
// workspaces per monitor of sets.js and the Overview changes of overview.js); input.js handles the
// pointer while the cube is open.
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

import {CubeScene} from './cube.js';
import {CubeInput} from './input.js';
import {Cube3DImpl} from './impl.js';
import {WorkspaceSets} from './sets.js';
import {OverviewFilter} from './overview.js';
import {ViewsMixin} from './views.js';
import {DecorMixin} from './decor.js';
import {WindowsMixin} from './windows.js';
import {DragMixin} from './drag.js';
import {PopupsMixin} from './popups.js';

// The parts of the scene are plain objects; their members (getters and setters too) go onto the class.
for (const part of [ViewsMixin, DecorMixin, WindowsMixin, DragMixin, PopupsMixin])
  Object.defineProperties(CubeScene.prototype, Object.getOwnPropertyDescriptors(part));

export default class Cube3D extends Extension {
  enable() {
    this._impl = new Cube3DImpl(this, {CubeScene, CubeInput, WorkspaceSets, OverviewFilter});
    this._impl.enable();
  }

  disable() {
    this._impl?.disable();
    this._impl = null;
  }
}
