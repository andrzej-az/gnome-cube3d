import time
from m0 import ev, S
from test_rot import shot
from m4lib import combo
CTRL, ALT, RIGHT, LEFT = 0xffe3, 0xffe9, 0xff53, 0xff51
def crit(): return sum(1 for l in open(S+'/shell.log') if 'CRITICAL' in l)
ev('''new Gio.Settings({schema_id:"org.gnome.mutter"}).set_boolean("dynamic-workspaces", false); await sleep(300);
const wm=global.workspace_manager; while(wm.get_n_workspaces()<4) wm.append_new_workspace(false, global.get_current_time()); await sleep(300);
const f=t=>global.get_window_actors().find(a=>a.meta_window.title.startsWith(t)).meta_window;
f("WinB").change_workspace_by_index(1,false); f("WinC").change_workspace_by_index(2,false); await sleep(400);
wm.get_workspace_by_index(0).activate(global.get_current_time()); await sleep(800); return 1''')
for i in range(3): ev('Main.overview.hide(); await sleep(900); return 1')
c0 = crit()
probe = '''const e=globalThis.__cube3d, s=e.scene; const out=[]; const t0=GLib.get_monotonic_time();
const id=GLib.timeout_add(GLib.PRIORITY_DEFAULT,60,()=>{out.push([Math.round((GLib.get_monotonic_time()-t0)/1000), s.isOpen, s.isOpen?Math.round(s.yaw):null, s.isOpen?Math.round(s.zoom):null, global.workspace_manager.get_active_workspace_index()]); return GLib.SOURCE_CONTINUE});
globalThis.__sw={out,id}; return 1'''
def run(keys, wait=1400):
    ev(probe); combo(keys, wait)
    r = ev('GLib.source_remove(globalThis.__sw.id); return globalThis.__sw.out')['out']
    print([x for x in r][:16])
print('right 0->1'); run([CTRL, ALT, RIGHT])
print('left 1->0'); run([CTRL, ALT, LEFT])
print('left 0->3 (wrap)'); run([CTRL, ALT, LEFT])
print('right 3->0 (wrap)'); run([CTRL, ALT, RIGHT])
print('rapid x2'); ev(probe); combo([CTRL, ALT, RIGHT], 120); combo([CTRL, ALT, RIGHT], 1400)
print(ev('GLib.source_remove(globalThis.__sw.id); const s=globalThis.__cube3d.scene; return [s.isOpen, global.workspace_manager.get_active_workspace_index(), globalThis.__sw.out.length]')['out'])
print('settings after (saved-zoom unchanged):', ev('return globalThis.__cube3d._settings.get_double("saved-zoom")')['out'])
print('criticals:', crit()-c0)
