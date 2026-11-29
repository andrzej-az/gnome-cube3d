import json, time
from m0 import ev, S
from test_rot import shot
from m4lib import combo, click_win, lines, WIN, sc, info
CTRL, ALT, SUPER, RIGHT = 0xffe3, 0xffe9, 0xffeb, 0xff53
def st(): return ev('''const s=globalThis.__cube3d.scene; const wm=global.workspace_manager;
return {open:s.isOpen, ws:wm.get_active_workspace_index(), face:s.isOpen?s.currentFace:null, yaw:s.isOpen?Math.round(s.yaw):null, zoom:s.isOpen?Math.round(s.zoom):null, frac:s.isOpen?Math.round(100*s.zoom/s.zoomMax)/100:null}''')['out']
def crit(): return sum(1 for l in open(S+'/shell.log') if 'CRITICAL' in l)
def setting(key, val, schema='org.gnome.shell.extensions.cube3d', kind='boolean'):
    import json as j
    if kind == 'boolean': v = 'true' if val else 'false'; m = 'set_boolean'
    elif kind == 'double': v = str(val); m = 'set_double'
    ev(f'''const src=Gio.SettingsSchemaSource.new_from_directory(globalThis.__cube3d.path+"/schemas", Gio.SettingsSchemaSource.get_default(), false); new Gio.Settings({{settings_schema: src.lookup("{schema}", false)}}).{m}("{key}", {v}); return 1''') if schema.endswith('cube3d') else \
    ev(f'new Gio.Settings({{schema_id:"{schema}"}}).{m}("{key}", {v}); return 1')
# --- setup (static 4 ws; A ws0, B ws1, C ws2)
ev('''new Gio.Settings({schema_id:"org.gnome.mutter"}).set_boolean("dynamic-workspaces", false); await sleep(300);
const wm=global.workspace_manager; while(wm.get_n_workspaces()<4) wm.append_new_workspace(false, global.get_current_time()); await sleep(300);
const f=t=>global.get_window_actors().find(a=>a.meta_window.title.startsWith(t)).meta_window;
f("WinB").change_workspace_by_index(1,false); f("WinC").change_workspace_by_index(2,false); await sleep(400);
wm.get_workspace_by_index(0).activate(global.get_current_time()); await sleep(800); return 1''')
for i in range(3): ev('Main.overview.hide(); await sleep(900); return 1')

print('--- A shortcut: open and close with the default <Super>c')
print('   before', st()['open'])
combo([SUPER, 0x63], 1500); print('   after Super+c:', st())
combo([SUPER, 0x63], 1500); print('   after Super+c again:', st()['open'])

print('--- B cancel returns to the workspace the cube was opened on')
combo([SUPER, 0x63], 1500)
for i in range(2): combo([CTRL, ALT, RIGHT], 800)
print('   rotated:', st())
combo([CTRL, SUPER, 0xff1b], 1800); print('   after Ctrl+Super+Escape:', st())
combo([SUPER, 0x63], 1500)

print('--- C zoom is remembered')
setting('restore-view', True); setting('saved-zoom', -1.0, kind='double')
ev('const s=globalThis.__cube3d.scene; s.zoomTo(s.zoomMax*0.3); await sleep(700); return 1')
print('   zoomed to', st()['frac'], '-> closing')
combo([SUPER, 0x63], 1500)
combo([SUPER, 0x63], 1500); print('   reopened at', st()['frac'], '(expect 0.3)')
setting('restore-view', False); combo([SUPER, 0x63], 1500); combo([SUPER, 0x63], 1500); print('   restore-view off, opens at', st()['frac'], '(expect the opening zoom 0.85)')
setting('restore-view', True)
combo([SUPER, 0x63], 1500)

print('--- D reduce motion (GNOME animations off): everything jumps')
ev('globalThis.__cube3d.exit({animate:false}); await sleep(600); return 1')
setting('enable-animations', False, 'org.gnome.desktop.interface'); time.sleep(0.5)
t0 = time.time(); combo([SUPER, 0x63], 300)
print('   opened at once:', ev('const s=globalThis.__cube3d.scene; return [s.isOpen, Math.round(s.zoom), s.busy]')['out'])
combo([CTRL, ALT, RIGHT], 300); print('   rotate right, at once:', ev('const s=globalThis.__cube3d.scene; return [Math.round(s.yaw), global.workspace_manager.get_active_workspace_index()]')['out'])
combo([SUPER, 0x63], 300); print('   closed at once:', st()['open'])
setting('enable-animations', True, 'org.gnome.desktop.interface')

print('--- E guards')
ev('globalThis.__cube3d.exit({animate:false}); await sleep(600); return 1')
ev('Main.overview.show(); await sleep(300); Main.overview.hide(); await sleep(1500); return 1')
combo([SUPER, 0x63], 1500); ev('Main.overview.show(); await sleep(1500); return 1'); print('   overview opens -> cube closed:', not st()['open'])
ev('Main.overview.hide(); await sleep(1500); return 1')
combo([SUPER, 0x63], 1500); ev('Main.layoutManager.emit("monitors-changed"); await sleep(600); return 1'); print('   monitors-changed -> cube closed:', not st()['open'])
r = ev('''const e=globalThis.__cube3d; const lm=Main.layoutManager; const d=Object.getOwnPropertyDescriptor(lm,"monitors"); const real=lm.monitors;
Object.defineProperty(lm,"monitors",{get:()=>[{},{}],configurable:true});
e.enter(); await sleep(500); const open=e.scene.isOpen;
if (d) Object.defineProperty(lm,"monitors",d); else delete lm.monitors;
return {open, restored: lm.monitors===real, notifications: Main.messageTray.getSources().flatMap(s=>s.notifications.map(n=>n.body))}''')
print('   two monitors -> refuses:', r['out'])
r = ev('''const em=Main.extensionManager; em.enableExtension("desktop-cube@schneegans.github.com"); await sleep(2500);
const e=globalThis.__cube3d; e.enter(); await sleep(600); const open=e.scene.isOpen; em.disableExtension("desktop-cube@schneegans.github.com"); await sleep(1500);
e.enter(); await sleep(1200); const open2=e.scene.isOpen; e.exit({animate:false}); return {withDesktopCube:open, afterDisabling:open2, last: Main.messageTray.getSources().flatMap(s=>s.notifications.map(n=>n.body)).slice(-1)}''', 40)
print('   Desktop Cube enabled -> refuses:', r.get('out'), r.get('error','')[:120])
print('criticals:', crit())
