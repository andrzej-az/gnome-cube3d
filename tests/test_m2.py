import json, time, glob
import numpy as np
from m0 import ev, S
from test_rot import shot, centroid

def state():
    return ev('''const s=globalThis.__cube3d.scene; const wm=global.workspace_manager;
return {yaw:Math.round(s.yaw*10)/10, ws:wm.get_active_workspace_index(), target:s.currentFace, open:s.isOpen,
 hidden:s._moved.filter(m=>!m.actor.visible).length, parents:[...new Set(s._moved.map(m=>m.actor.get_parent()?.name))].length}''')['out']

def key_combo(keys):  # list of keyvals pressed together, then released
    ks = ','.join(hex(k) for k in keys)
    ev(f'''const ks=[{ks}]; for(const k of ks){{kbd.notify_keyval(us(),k,Clutter.KeyState.PRESSED); await sleep(30);}}
await sleep(60); for(const k of [...ks].reverse()){{kbd.notify_keyval(us(),k,Clutter.KeyState.RELEASED); await sleep(30);}} return 1''')
CTRL, ALT, RIGHT, LEFT = 0xffe3, 0xffe9, 0xff53, 0xff51

# setup: 4 static workspaces, A ws0, B ws1, C ws2
r = ev('''new Gio.Settings({schema_id:"org.gnome.mutter"}).set_boolean("dynamic-workspaces", false); await sleep(300);
const wm=global.workspace_manager; while(wm.get_n_workspaces()<4) wm.append_new_workspace(false, global.get_current_time()); await sleep(300);
const f=t=>global.get_window_actors().find(a=>a.meta_window.title.startsWith(t)).meta_window;
f("WinB").change_workspace_by_index(1,false); f("WinC").change_workspace_by_index(2,false); await sleep(400);
wm.get_workspace_by_index(0).activate(global.get_current_time()); Main.overview.hide(); await sleep(1500); return wm.get_n_workspaces()''')
print('setup', r.get('out'), r.get('error',''))
ev('globalThis.__cube3d.enter({animate:false}); const s=globalThis.__cube3d.scene; s.setView({pitch:12, zoomDepth:900}); await sleep(600); return 1')
print('open', state())

print('--- keyboard: Ctrl+Alt+Right x6 (wraps 4->1 twice around), then Left x6')
seq=[]
for i in range(6):
    key_combo([CTRL, ALT, RIGHT]); time.sleep(0.9); seq.append(state())
print('right:', [(x['yaw'], x['ws']) for x in seq])
img = shot('m2_after_right'); print('   hidden real actors:', seq[-1]['hidden'])
seq=[]
for i in range(6):
    key_combo([CTRL, ALT, LEFT]); time.sleep(0.9); seq.append(state())
print('left: ', [(x['yaw'], x['ws']) for x in seq])

print('--- jump via workspace activate (shortest path)')
for w in (3, 2, 0, 1):
    ev(f'global.workspace_manager.get_workspace_by_index({w}).activate(global.get_current_time()); await sleep(900); return 1')
    st = state(); print(f'   -> ws{w}: yaw {st["yaw"]} (face {st["target"]}), active ws {st["ws"]}')
