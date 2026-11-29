// SPDX-License-Identifier: GPL-2.0-or-later
import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';
import {buildPreferences} from './prefsPage.js';

export default class Cube3DPreferences extends ExtensionPreferences {
  fillPreferencesWindow(window) {
    window.set_default_size(0, 740);
    buildPreferences(window, this.getSettings(), s => this.gettext(s), this.metadata);
  }
}
