// Tabbed preferences: build the window, show every page in turn, check the settings plumbing.
import Adw from 'gi://Adw';
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

const dir = GLib.getenv('CUBE_EXT_DIR');
const logFile = GLib.getenv('PAGE_LOG');
const {buildPreferences} = await import(`file://${dir}/prefsPage.js`);
const app = new Adw.Application({application_id: 'local.cube3d.prefstest3', flags: Gio.ApplicationFlags.NON_UNIQUE});
const find = (w, pred, out = []) => { if (pred(w)) out.push(w); for (let c = w.get_first_child(); c; c = c.get_next_sibling()) find(c, pred, out); return out; };
const mark = text => { const f = Gio.File.new_for_path(logFile); const s = f.append_to(Gio.FileCreateFlags.NONE, null); s.write_all(text + '\n', null); s.close(null); };
app.connect('activate', () => {
  const win = new Adw.PreferencesWindow({application: app, default_width: 760, default_height: 740, title: 'Cube3D'});
  const settings = new Gio.Settings({schema_id: 'org.gnome.shell.extensions.cube3d'});
  const meta = JSON.parse(new TextDecoder().decode(GLib.file_get_contents(`${dir}/metadata.json`)[1]));
  const {pages, rows} = buildPreferences(win, settings, s => s, meta);
  win.present();
  const out = {pages: pages.map(p => p.title), shortcutRows: rows.length};
  let i = 0;
  GLib.timeout_add(GLib.PRIORITY_DEFAULT, 1500, () => {
    if (i < pages.length) { win.set_visible_page(pages[i]); mark(`PAGE ${i} ${pages[i].title}`); i++; return GLib.SOURCE_CONTINUE; }
    // plumbing: a combo row writes the setting, sensitivity follows the switches
    const combos = find(win, w => w instanceof Adw.ComboRow);
    out.combos = combos.length;
    const backdrop = combos.find(c => c.title === 'Backdrop');
    backdrop.selected = 1;
    out.backdropMode = settings.get_string('backdrop-mode');
    const colorRows = find(win, w => w instanceof Adw.ActionRow && w.title === 'Colour');
    out.colourRowsSensitive = colorRows.map(r => r.sensitive);
    const sep = find(win, w => w instanceof Adw.SwitchRow && w.title === 'Separate workspaces for each monitor')[0];
    out.separateSwitchSensitive = sep.sensitive;
    const about = find(win, w => w instanceof Adw.ActionRow && w.title === 'Version')[0];
    out.version = about.subtitle;
    mark('RESULT ' + JSON.stringify(out));
    GLib.timeout_add(GLib.PRIORITY_DEFAULT, 800, () => { app.quit(); return GLib.SOURCE_REMOVE; });
    return GLib.SOURCE_REMOVE;
  });
});
app.run([]);
