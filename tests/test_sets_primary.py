# Separate workspaces switch GNOME to "workspaces on all monitors" themselves, and give the old value back.
from m0 import ev, S
def crit(): return sum(1 for l in open(S+'/shell.log') if 'CRITICAL' in l or 'JS ERROR' in l)
for i in range(3): ev('Main.overview.hide(); await sleep(800); return 1')
c0 = crit()
H = '''const sets=globalThis.__cube3d.sets; const ext=globalThis.__cube3d; const mut=new Gio.Settings({schema_id:"org.gnome.mutter"}); const wmp=new Gio.Settings({schema_id:"org.gnome.desktop.wm.preferences"}); const wm=global.workspace_manager;
const st=()=>({primaryOnly:mut.get_boolean("workspaces-only-on-primary"), dynamic:mut.get_boolean("dynamic-workspaces"), n:wm.get_n_workspaces(), active:sets.active, prevPrimary:ext._settings.get_string("prev-primary-only"), prevDyn:ext._settings.get_string("prev-dynamic"), tries:sets._fixTries});
'''
def q(code, t=60):
    r = ev(H+code, t); return r.get('out', r)
print('1 GNOME as most people have it (primary only, dynamic):', q('mut.set_boolean("workspaces-only-on-primary", true); mut.set_boolean("dynamic-workspaces", true); await sleep(800); return st()'))
print('2 switch the feature on:', q('ext._settings.set_boolean("separate-workspaces", true); await sleep(4500); return st()'))
print('3 switch it off (values come back):', q('ext._settings.set_boolean("separate-workspaces", false); await sleep(1500); return st()'))
print('4 on again with workspaces already on all monitors (nothing to remember):', q('mut.set_boolean("workspaces-only-on-primary", false); mut.set_boolean("dynamic-workspaces", false); wmp.set_int("num-workspaces", 8); await sleep(800); ext._settings.set_boolean("separate-workspaces", true); await sleep(3500); return st()'))
print('   off again, primary stays off:', q('ext._settings.set_boolean("separate-workspaces", false); await sleep(1500); return st()'))
print('5 something keeps switching the setting back (gives up after 5 tries, no endless loop):', q('''const id=mut.connect("changed::workspaces-only-on-primary", ()=>{ if(!mut.get_boolean("workspaces-only-on-primary")) GLib.idle_add(GLib.PRIORITY_DEFAULT,()=>{mut.set_boolean("workspaces-only-on-primary", true); return GLib.SOURCE_REMOVE;}); });
mut.set_boolean("workspaces-only-on-primary", true); await sleep(500); ext._settings.set_boolean("separate-workspaces", true); await sleep(6000); const r=st(); await sleep(2500); const r2=st(); mut.disconnect(id); return {r, later:r2}'''))
print('6 off: restored:', q('ext._settings.set_boolean("separate-workspaces", false); await sleep(1500); return st()'))
print('criticals new:', crit()-c0)
