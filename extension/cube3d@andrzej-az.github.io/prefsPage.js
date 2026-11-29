// SPDX-License-Identifier: GPL-2.0-or-later
// The preferences UI, independent of the extension runtime so that it can be tested stand-alone.
import Adw from 'gi://Adw';
import GLib from 'gi://GLib';
import Gdk from 'gi://Gdk';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

// Schemas whose shortcuts we compare ours with (FR-29)
const CONFLICT_SCHEMAS = [
  'org.gnome.desktop.wm.keybindings', 'org.gnome.shell.keybindings',
  'org.gnome.mutter.keybindings', 'org.gnome.mutter.wayland.keybindings',
  'org.gnome.settings-daemon.plugins.media-keys',
];
const OWN_KEYS = ['toggle-cube', 'zoom-in', 'zoom-out', 'cancel-cube'];

function normalize(accel) {
  const [ok, key, mods] = Gtk.accelerator_parse(accel);
  return ok ? Gtk.accelerator_name(key, mods) : null;
}

// accelerator -> ["schema key", ...] for every shortcut in the schemas above
export function collectShortcuts() {
  const map = new Map();
  const source = Gio.SettingsSchemaSource.get_default();
  for (const id of CONFLICT_SCHEMAS) {
    const schema = source.lookup(id, true);
    if (!schema) continue;
    const settings = new Gio.Settings({schema_id: id});
    for (const key of schema.list_keys()) {
      if (schema.get_key(key).get_value_type().dup_string() !== 'as') continue;
      for (const a of settings.get_strv(key)) {
        const n = normalize(a);
        if (!n) continue;
        if (!map.has(n)) map.set(n, []);
        map.get(n).push(`${id.split('.').pop()}/${key}`);
      }
    }
  }
  return map;
}


// Pages like dash-to-panel's preferences: one Adw.PreferencesPage per topic, each with an icon and a
// title, so that the window shows them as tabs in its header bar; groups inside, rows with the
// controls as suffixes, search in the header.
export function buildPreferences(window, settings, _, metadata = {}) {
  window.set_search_enabled(true);
  const ui = makeHelpers(window, settings, _);
  const cube = cubePage(ui);
  const look = appearancePage(ui);
  const mons = monitorsPage(ui);
  const {page: ctl, rows} = controlsPage(ui);
  const about = aboutPage(ui, metadata);
  return {page: cube, pages: [cube, look, mons, ctl, about], rows};
}

// The row builders every page uses; each takes the group to add to and binds a setting.
function makeHelpers(window, settings, _) {
  const makePage = (title, icon) => {
    const page = new Adw.PreferencesPage({title, icon_name: icon});
    window.add(page);
    return page;
  };
  const group = (page, title, description = null) => {
    const g = new Adw.PreferencesGroup({
      title, description: description ? GLib.markup_escape_text(description, -1) : null});
    page.add(g);
    return g;
  };
  const toggle = (g, title, subtitle, key) => {
    const row = new Adw.SwitchRow({title, subtitle});
    settings.bind(key, row, 'active', Gio.SettingsBindFlags.DEFAULT);
    g.add(row);
    return row;
  };
  const spin = (g, title, subtitle, key, lower, upper, step, digits = 0) => {
    const row = new Adw.SpinRow({
      title, subtitle, digits,
      adjustment: new Gtk.Adjustment({lower, upper, step_increment: step, page_increment: step * 10}),
    });
    settings.bind(key, row, 'value', Gio.SettingsBindFlags.DEFAULT);
    g.add(row);
    return row;
  };
  // a combo row bound to a string key: choices = [[value, label], ...]
  const choice = (g, title, subtitle, key, choices) => {
    const row = new Adw.ComboRow({title, subtitle, model: Gtk.StringList.new(choices.map(c => c[1]))});
    const sync = () => { row.selected = Math.max(0, choices.findIndex(c => c[0] === settings.get_string(key))); };
    sync();
    row.connect('notify::selected', () => settings.set_string(key, choices[row.selected][0]));
    settings.connect(`changed::${key}`, sync);
    g.add(row);
    return row;
  };
  // a row is usable only while a condition holds (re-evaluated when the keys it depends on change)
  const enableWhen = (row, keys, test) => {
    const update = () => { row.sensitive = test(); };
    for (const k of keys) settings.connect(`changed::${k}`, update);
    update();
  };
  const colorRow = (g, title, subtitle, key) => {
    const row = new Adw.ActionRow({title, subtitle});
    const rgba = new Gdk.RGBA();
    rgba.parse(settings.get_string(key));
    const button = new Gtk.ColorDialogButton({dialog: new Gtk.ColorDialog(), rgba, valign: Gtk.Align.CENTER});
    button.connect('notify::rgba', () => settings.set_string(key, button.get_rgba().to_string()));
    row.add_suffix(button);
    g.add(row);
    return row;
  };
  const imageRow = (g, title, subtitle, key) => {
    const row = new Adw.ActionRow({title, subtitle});
    const show = () => { row.subtitle = GLib.markup_escape_text(settings.get_string(key) || subtitle, -1); };
    const chooseBtn = new Gtk.Button({label: _('Choose…'), valign: Gtk.Align.CENTER});
    const clear = new Gtk.Button({icon_name: 'edit-clear-symbolic', valign: Gtk.Align.CENTER, tooltip_text: _('No image')});
    chooseBtn.connect('clicked', () => {
      const filter = new Gtk.FileFilter({name: _('Images')});
      filter.add_mime_type('image/*');
      const filters = new Gio.ListStore({item_type: Gtk.FileFilter});
      filters.append(filter);
      const dialog = new Gtk.FileDialog({title, filters});
      dialog.open(window, null, (d, res) => {
        try { settings.set_string(key, d.open_finish(res).get_path()); } catch (_e) { /* cancelled */ }
      });
    });
    clear.connect('clicked', () => settings.set_string(key, ''));
    row.add_suffix(chooseBtn);
    row.add_suffix(clear);
    settings.connect(`changed::${key}`, show);
    show();
    g.add(row);
    return row;
  };
  return {window, settings, _, makePage, group, toggle, spin, choice, enableWhen, colorRow, imageRow};
}

function cubePage({settings, _, makePage, group, toggle, spin, enableWhen}) {
  const cube = makePage(_('Cube'), 'view-grid-symbolic');
  const view = group(cube, _('View'));
  spin(view, _('Opening zoom'), _('How far away the cube starts (0 = flat, 1 = whole cube in view); used when the zoom is not remembered or none is saved yet'),
    'zoom-out-depth', 0, 1, 0.05, 2);
  spin(view, _('Zoom step'), _('One wheel notch or key press, as a fraction of the whole range'),
    'zoom-step', 0.02, 0.5, 0.01, 2);
  spin(view, _('Tilt'), _('Tilt of the cube when it opens, in degrees; the top shows from about 20'), 'pitch-angle', 0, 60, 1, 0);
  toggle(view, _('Tilt springs back'), _('After dragging the cube up or down'), 'pitch-spring-back');
  toggle(view, _('Remember zoom'), _('Open the cube with the zoom you used last time (and the tilt, when it does not spring back)'), 'restore-view');
  toggle(view, _('Leave the cube at 1:1'), _('Zooming in all the way returns to the normal desktop'),
    'auto-flatten');

  const anim = group(cube, _('Animation'),
    _('All animations are skipped when GNOME animations are switched off (Settings, Accessibility).'));
  spin(anim, _('Open and close duration'), _('Milliseconds'), 'animation-time', 0, 2000, 50, 0);
  toggle(anim, _('Animate workspace switching'),
    _('Normal workspace switches (shortcuts, panel, Super+number) play as a cube turning'), 'animate-switching');
  toggle(anim, _('Wrap around'),
    _('The workspace shortcuts go from the last workspace to the first and back'), 'wrap-switching');
  const swTime = spin(anim, _('Switch duration'), _('Milliseconds'), 'switch-time', 150, 2000, 50, 0);
  const swZoom = spin(anim, _('Switch zoom-out'), _('How far the cube moves away while turning, 0 = stays flat'),
    'switch-zoom', 0, 1, 0.05, 2);
  for (const r of [swTime, swZoom]) enableWhen(r, ['animate-switching'], () => settings.get_boolean('animate-switching'));
  return cube;
}

function appearancePage({settings, _, makePage, group, toggle, choice, enableWhen, colorRow, imageRow}) {
  const look = makePage(_('Appearance'), 'preferences-desktop-appearance-symbolic');
  const back = group(look, _('Behind the cube'), _('What the cube is drawn on.'));
  choice(back, _('Backdrop'), _('Your wallpaper, a colour or an image'), 'backdrop-mode',
    [['wallpaper', _('Wallpaper')], ['color', _('Colour')], ['image', _('Image')]]);
  const bdColor = colorRow(back, _('Colour'), _('Used when the backdrop is a colour'), 'backdrop-color');
  const bdImage = imageRow(back, _('Image'), _('Used when the backdrop is an image'), 'backdrop-image');
  enableWhen(bdColor, ['backdrop-mode'], () => settings.get_string('backdrop-mode') === 'color');
  enableWhen(bdImage, ['backdrop-mode'], () => settings.get_string('backdrop-mode') === 'image');

  const caps = group(look, _('Top and bottom'), _('Close the cube so that it can be looked at from above and below.'));
  toggle(caps, _('Draw top and bottom'), _('Tilt the cube (drag up or down, Ctrl+Alt+Up/Down) to see them'), 'caps-enabled');
  const capMode = choice(caps, _('They show'), _('Your wallpaper, a colour or an image'), 'cap-mode',
    [['wallpaper', _('Wallpaper')], ['color', _('Colour')], ['image', _('Image')]]);
  const capColor = colorRow(caps, _('Colour'), _('Used for a colour, and where the wallpaper cannot be read'), 'cap-color');
  const capImage = imageRow(caps, _('Image'), _('Used when they show an image'), 'cap-image');
  enableWhen(capMode, ['caps-enabled'], () => settings.get_boolean('caps-enabled'));
  enableWhen(capColor, ['caps-enabled'], () => settings.get_boolean('caps-enabled'));
  enableWhen(capImage, ['caps-enabled', 'cap-mode'], () => settings.get_boolean('caps-enabled') && settings.get_string('cap-mode') === 'image');
  return look;
}

function monitorsPage({settings, _, makePage, group, toggle, spin, choice, enableWhen}) {
  const nMonitors = Gdk.Display.get_default()?.get_monitors().get_n_items() ?? 1;
  const mons = makePage(_('Monitors'), 'video-display-symbolic');
  const where = group(mons, _('Cube'),
    nMonitors > 1 ? null : _('Only one monitor was found: these settings have no effect.'));
  const shown = choice(where, _('Show the cube on'),
    _('All monitors, the primary monitor only, or the monitor the pointer is on when the cube opens. The other monitors stay a normal desktop.'),
    'cube-monitors', [['all', _('All monitors')], ['primary', _('Primary monitor')], ['pointer', _('Monitor under the pointer')]]);
  const several = choice(where, _('Several cubes'),
    _('With workspaces on all monitors: the same face on every monitor, the next face along the row, or a cube per monitor that turns on its own (while the cube is open).'),
    'cube-mode', [['together', _('Same face')], ['panorama', _('Panorama')], ['independent', _('Independent')]]);
  const wsGroup = group(mons, _('Workspaces'),
    _('Switches GNOME to workspaces on all monitors and fixes the number of workspaces (this number for each monitor you have: 4 for one, 8 for two). Your GNOME settings come back when you switch this off.'));
  const sep = toggle(wsGroup, _('Separate workspaces for each monitor'),
    _('Every monitor has its own workspaces and switches them on its own; the workspace shortcuts and the panel scroll act on the monitor under the pointer.'),
    'separate-workspaces');
  const perMon = spin(wsGroup, _('Workspaces per monitor'), _('The total follows the monitors: this number times the number of monitors'),
    'workspaces-per-monitor', 1, 12, 1, 0);
  // one monitor: nothing here applies; separate workspaces use independent cubes by themselves
  enableWhen(shown, [], () => nMonitors > 1);
  enableWhen(several, ['separate-workspaces'], () => nMonitors > 1 && !settings.get_boolean('separate-workspaces'));
  enableWhen(perMon, ['separate-workspaces'], () => settings.get_boolean('separate-workspaces'));
  return mons;
}

function controlsPage({settings, _, makePage, group, spin, choice}) {
  const shortcuts = collectShortcuts();
  const ctl = makePage(_('Controls'), 'input-keyboard-symbolic');
  const sc = group(ctl, _('Shortcuts'),
    _('Several shortcuts can be given, separated by commas, for example <Control><Alt>Down. ' +
      'While the cube is open it turns with your normal workspace shortcuts (GNOME Settings, ' +
      'Keyboard, Navigation); they do not stop at the last workspace.'));
  const rows = [];
  const shortcutRow = (title, key) => {
    const row = new Adw.EntryRow({title, show_apply_button: true});
    const refresh = () => {
      const current = settings.get_strv(key);
      row.set_text(current.join(', '));
      row.remove_css_class('error');
      // conflicts: other schemas, and our own other shortcuts
      const hits = [];
      for (const a of current) {
        const n = normalize(a);
        if (n && shortcuts.has(n)) hits.push(`${a}: ${shortcuts.get(n).join(', ')}`);
        for (const other of OWN_KEYS) {
          if (other === key) continue;
          if (settings.get_strv(other).map(normalize).includes(n)) hits.push(`${a}: ${other}`);
        }
      }
      row.remove_css_class('warning');
      if (hits.length) row.add_css_class('warning');
      row.set_tooltip_text(hits.length ? `${_('Also used by')}: ${hits.join('; ')}` : null);
    };
    row.connect('apply', () => {
      const list = row.get_text().split(',').map(s => s.trim()).filter(Boolean);
      if (list.some(a => !normalize(a))) { row.add_css_class('error'); return; }
      settings.set_strv(key, list.map(normalize));
    });
    settings.connect(`changed::${key}`, refresh);
    refresh();
    sc.add(row);
    rows.push(row);
  };
  shortcutRow(_('Open and close the cube'), 'toggle-cube');
  shortcutRow(_('Zoom in (cube moves closer)'), 'zoom-in');
  shortcutRow(_('Zoom out (cube moves away)'), 'zoom-out');
  shortcutRow(_('Cancel and return to the starting workspace'), 'cancel-cube');
  // A plain Escape is deliberately not offered: Wayland keeps key events for the focused
  // application away from the extension, and taking Escape globally would break every app.

  const mouse = group(ctl, _('Mouse'));
  choice(mouse, _('Rotate with the mouse while holding'),
    _('Hold these keys and drag, anywhere, also over windows. With the cube closed: a close-up turn.'),
    'drag-modifier', [['', _('Off')], ['<Control><Alt>', 'Ctrl+Alt'], ['<Control><Shift>', 'Ctrl+Shift'],
      ['<Alt><Shift>', 'Alt+Shift'], ['<Alt>', 'Alt'], ['<Control>', 'Ctrl'], ['<Super>', 'Super']]);
  const win = group(ctl, _('Dragging windows'),
    _('Hold a dragged window at the screen edge to move it to the next workspace.'));
  spin(win, _('Edge width'), _('Pixels'), 'edge-zone', 1, 50, 1, 0);
  spin(win, _('Delay'), _('Milliseconds at the edge before the window moves'), 'edge-delay', 100, 3000, 50, 0);
  return {page: ctl, rows};
}

function aboutPage({settings, _, makePage, group, window}, metadata) {
  const about = makePage(_('About'), 'help-about-symbolic');
  const info = group(about, metadata.name ?? 'Cube3D', metadata.description ?? null);
  const versionRow = new Adw.ActionRow({title: _('Version'), subtitle: String(metadata['version-name'] ?? '')});
  info.add(versionRow);
  const shell = new Adw.ActionRow({title: _('GNOME Shell'), subtitle: (metadata['shell-version'] ?? []).join(', ')});
  info.add(shell);
  const reset = group(about, _('Settings'));
  const resetRow = new Adw.ActionRow({title: _('Reset all settings'),
    subtitle: _('Back to the defaults (shortcuts, appearance, monitors, animation)')});
  const resetBtn = new Gtk.Button({label: _('Reset…'), valign: Gtk.Align.CENTER, css_classes: ['destructive-action']});
  resetBtn.connect('clicked', () => {
    const dialog = new Adw.AlertDialog({heading: _('Reset all settings?'),
      body: _('Every Cube3D setting goes back to its default. Separate workspaces are switched off.')});
    dialog.add_response('cancel', _('Cancel'));
    dialog.add_response('reset', _('Reset'));
    dialog.set_response_appearance('reset', Adw.ResponseAppearance.DESTRUCTIVE);
    dialog.set_default_response('cancel');
    dialog.connect('response', (d, id) => {
      if (id !== 'reset') return;
      for (const key of settings.settings_schema.list_keys())
        if (!key.startsWith('prev-') && !key.startsWith('saved-')) settings.reset(key);
    });
    dialog.present(window);
  });
  resetRow.add_suffix(resetBtn);
  reset.add(resetRow);
  return about;
}
