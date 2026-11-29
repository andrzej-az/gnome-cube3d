import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';
Gtk.init();
const dir = GLib.getenv('CUBE_EXT_DIR');
const {collectShortcuts} = await import(`file://${dir}/prefsPage.js`);
const map = collectShortcuts();
const src = Gio.SettingsSchemaSource.new_from_directory(`${dir}/schemas`, Gio.SettingsSchemaSource.get_default(), false);
const schema = src.lookup('org.gnome.shell.extensions.cube3d', false);
const st = Gio.Settings.new_full(schema, null, null);
for (const key of ['toggle-cube', 'zoom-in', 'zoom-out', 'cancel-cube']) {
  for (const a of st.get_strv(key)) {
    const [ok, k, m] = Gtk.accelerator_parse(a);
    const n = Gtk.accelerator_name(k, m);
    print(`${key} ${a} -> ${map.has(n) ? 'CONFLICT ' + map.get(n).join(', ') : 'free'}`);
  }
}
