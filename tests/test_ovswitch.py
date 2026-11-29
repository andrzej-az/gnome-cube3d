# In the Overview, switching a workspace on one monitor must not move the other monitor.
from m0 import ev, S
from m4lib import combo
CTRL, ALT, RIGHT, PGDN = 0xffe3, 0xffe9, 0xff53, 0xff56
def crit(): return sum(1 for l in open(S+'/shell.log') if 'CRITICAL' in l or 'JS ERROR' in l)
for i in range(3): ev('Main.overview.hide(); await sleep(800); return 1')
c0 = crit()
H = '''const wm=global.workspace_manager; const sets=globalThis.__cube3d.sets;
const st=()=>({cur:sets._current, active:wm.get_active_workspace_index(), fk:sets._focusK});
'''
def q(code, t=60):
    r = ev(H+code, t); return r.get('out', r)
print('1 setup:', q('''new Gio.Settings({schema_id:"org.gnome.mutter"}).set_boolean("workspaces-only-on-primary", false); await sleep(600);
globalThis.__cube3d._settings.set_boolean("separate-workspaces", true); await sleep(3500); Main.overview.show(); await sleep(2500); return st()'''))
for mon, x in ((1, 1900), (0, 300)):
    print(f'-- pointer on monitor {mon+1}')
    q(f'ptr.notify_absolute_motion(us(),{x},400); await sleep(400); return 1')
    print('  wheel down:', q('ptr.notify_discrete_scroll(us(),Clutter.ScrollDirection.DOWN,Clutter.ScrollSource.WHEEL,false); await sleep(1200); return st()'))
    combo([CTRL, ALT, RIGHT], 1000)
    print('  Ctrl+Alt+Right:', q('return st()'))
    print('  Page Down:', q(f'kbd.notify_keyval(us(),{PGDN},Clutter.KeyState.PRESSED); await sleep(40); kbd.notify_keyval(us(),{PGDN},Clutter.KeyState.RELEASED); await sleep(1200); return st()'))
print('criticals new:', crit()-c0)
