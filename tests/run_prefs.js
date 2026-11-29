// Stand-alone test of the preferences UI (not the extension runtime): gjs -m run_prefs.js
import Adw from 'gi://Adw';
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';

const dir = GLib.getenv('CUBE_EXT_DIR');
const {buildPreferences} = await import(`file://${dir}/prefsPage.js`);
const app = new Adw.Application({application_id: 'local.cube3d.prefstest', flags: Gio.ApplicationFlags.NON_UNIQUE});
app.connect('activate', () => {
  const win = new Adw.PreferencesWindow({application: app, default_width: 620, default_height: 780, title: 'Cube3D'});
  const settings = new Gio.Settings({schema_id: 'org.gnome.shell.extensions.cube3d'});
  const {rows} = buildPreferences(win, settings, s => s);
  win.present();
  GLib.timeout_add(GLib.PRIORITY_DEFAULT, 2500, () => {
    const out = {};
    // valid shortcut edit
    rows[0].set_text('<Control><Alt>Up, <Super>F9'); rows[0].emit('apply');
    out.toggle = settings.get_strv('toggle-cube');
    // invalid shortcut
    rows[1].set_text('not a shortcut'); rows[1].emit('apply');
    out.invalidFlagged = rows[1].has_css_class('error'); out.zoomInUnchanged = settings.get_strv('zoom-in');
    // conflict with GNOME's own workspace shortcut
    rows[2].set_text('<Control><Alt>Left'); rows[2].emit('apply');
    out.conflict = {warning: rows[2].has_css_class('warning'), tooltip: rows[2].get_tooltip_text()};
    // no conflict
    rows[3].set_text('<Control><Alt>Escape'); rows[3].emit('apply');
    out.noConflict = {warning: rows[3].has_css_class('warning'), tooltip: rows[3].get_tooltip_text()};
    print('RESULT ' + JSON.stringify(out));
    return GLib.SOURCE_REMOVE;
  });
});
app.run([]);
