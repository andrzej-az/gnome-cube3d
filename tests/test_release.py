# Smoke test of the packaged bundle on two monitors (workspaces on all monitors).
import time
from m0 import ev, S
from m4lib import combo
CTRL, ALT, SUPER, UP, DOWN, RIGHT, LEFT = 0xffe3, 0xffe9, 0xffeb, 0xff52, 0xff54, 0xff53, 0xff51
def crit(): return sum(1 for l in open(S+'/shell.log') if 'CRITICAL' in l or 'JS ERROR' in l)
def st(): return ev('''const s=globalThis.__cube3d.scene, wm=global.workspace_manager; const v=s.isOpen?s._views[0]:null; return {open:s.isOpen, views:s.isOpen?s._views.length:0, ws:wm.get_active_workspace_index(), yaw:s.isOpen?Math.round(s.yaw):null, pitch:s.isOpen?Math.round(s.pitch):null, zoom:s.isOpen?Math.round(s.zoom):null, top:v?.capTris?.top?.[0]?.opacity, bottom:v?.capTris?.bottom?.[0]?.opacity}''')['out']
for i in range(3): ev('Main.overview.hide(); await sleep(800); return 1')
print('extension', ev('return [Main.extensionManager.lookup("cube3d@andrzej-az.github.io").state, Main.extensionManager.lookup("cube3d@andrzej-az.github.io").metadata["version-name"]]')['out'])
ev('''new Gio.Settings({schema_id:"org.gnome.mutter"}).set_boolean("workspaces-only-on-primary", false); new Gio.Settings({schema_id:"org.gnome.mutter"}).set_boolean("dynamic-workspaces", false); await sleep(500);
const wm=global.workspace_manager; while(wm.get_n_workspaces()<4) wm.append_new_workspace(false, global.get_current_time()); await sleep(400); wm.get_workspace_by_index(0).activate(global.get_current_time()); await sleep(600); return 1''')
c0=crit()
combo([SUPER, 0x63], 1800); print('1 Super+C opens (two cubes):', st())
combo([CTRL, ALT, RIGHT], 900); print('2 Ctrl+Alt+Right:', st())
combo([CTRL, ALT, UP], 700); combo([CTRL, ALT, UP], 700); print('3 Ctrl+Alt+Up twice (top):', st())
combo([CTRL, ALT, DOWN], 700); combo([CTRL, ALT, DOWN], 700); combo([CTRL, ALT, DOWN], 700); print('4 Down x3 (bottom):', st())
combo([SUPER, 0x63], 1800); print('5 Super+C closes:', st())
combo([CTRL, ALT, LEFT], 1200); print('6 closed: Ctrl+Alt+Left (animated switch):', st()['ws'])
combo([CTRL, ALT, LEFT], 1200); print('7 closed: Ctrl+Alt+Left wraps:', st()['ws'])
# 8 close-up gesture from the plain desktop
r=ev(f'''kbd.notify_keyval(us(),{CTRL},Clutter.KeyState.PRESSED); kbd.notify_keyval(us(),{ALT},Clutter.KeyState.PRESSED); await sleep(300);
ptr.notify_absolute_motion(us(),900,500); await sleep(250); ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.PRESSED); await sleep(200);
const s=globalThis.__cube3d.scene; const o={{open:s.isOpen, zoom:Math.round(s.zoom)}};
for (let dx=0; dx>=-700; dx-=50) {{ ptr.notify_absolute_motion(us(),900+dx,500); await sleep(40); }} o.yaw=Math.round(s.yaw);
ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.RELEASED); await sleep(1500);
kbd.notify_keyval(us(),{ALT},Clutter.KeyState.RELEASED); kbd.notify_keyval(us(),{CTRL},Clutter.KeyState.RELEASED); await sleep(300);
o.afterOpen=s.isOpen; o.ws=global.workspace_manager.get_active_workspace_index(); return o''', 60)
print('8 Ctrl+Alt+press+drag from the desktop:', r.get('out'), r.get('error','')[:150])
print('errors', crit()-c0)
