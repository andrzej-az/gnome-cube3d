import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';
Gtk.init();
const {collectShortcuts} = await import(`file://${GLib.getenv('CUBE_EXT_DIR')}/prefsPage.js`);
const map = collectShortcuts();
for (const a of ['<Super>c', '<Control><Alt>c', '<Super>grave', '<Control><Super>c', '<Control><Super>Escape', '<Control><Alt><Super>Escape', '<Super><Alt>c']) {
  const [ok, k, m] = Gtk.accelerator_parse(a); const n = Gtk.accelerator_name(k, m);
  print(`${a} -> ${map.has(n) ? 'CONFLICT ' + map.get(n).join(', ') : 'free'}`);
}
