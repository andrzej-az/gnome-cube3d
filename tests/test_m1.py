import json, numpy as np
from PIL import Image
from m0 import ev, S
from test_rot import shot

def snap(name): return shot(name)
def rects():
    return ev('''return global.get_window_actors().map(a=>{const r=a.meta_window.get_frame_rect(); return [a.meta_window.title, r.x,r.y,r.width,r.height, a.meta_window.get_workspace()?.index(), a.get_parent().toString().split(" ")[1]]})''')['out']

# setup: 4 static workspaces, WinB on ws1, WinC on ws2, active ws0
r = ev('''new Gio.Settings({schema_id:"org.gnome.mutter"}).set_boolean("dynamic-workspaces", false); await sleep(300);
const wm=global.workspace_manager; while(wm.get_n_workspaces()<4) wm.append_new_workspace(false, global.get_current_time()); await sleep(300);
const f=t=>global.get_window_actors().find(a=>a.meta_window.title.startsWith(t)).meta_window;
f("WinB").change_workspace_by_index(1,false); f("WinC").change_workspace_by_index(2,false); await sleep(500);
wm.get_workspace_by_index(0).activate(global.get_current_time()); await sleep(800);
return wm.get_n_workspaces()''')
print('setup', r.get('out'), r.get('error', ''))
print('overview visible:', ev('Main.overview.hide(); await sleep(1200); return Main.overview.visible')['out'])
before = rects(); print('rects before:', before)
import time; time.sleep(2); A = snap("m1_flat")

# enter without animation at 1:1 (pitch 0, zoom 0) -> must equal flat
r = ev('globalThis.__cube3d.scene.enter({animate:false, pitch:0, zoom:0}); await sleep(600); return 1'); print('enter', r.get('error',''))
B = snap('m1_cube_1to1')
d = np.abs(A - B).sum(axis=2)
body = d[40:, :]      # below the top bar
bar = d[:40, :]
print('1:1 diff vs flat: body pixels differing >30:', int((body > 30).sum()), 'of', body.size, '| top bar:', int((bar > 30).sum()), 'of', bar.size)
during = rects(); print('rects during (1:1 cube):', during)

# zoomed-out tilted view
ev('globalThis.__cube3d.scene.setView({pitch:14, zoomDepth:1100}); globalThis.__cube3d.scene.yaw = 0; await sleep(500); return 1'); snap('m1_view0')
ev('globalThis.__cube3d.scene.yaw = 45; await sleep(500); return 1'); snap('m1_view45')
print('rects mid-cube:', rects() == during)

# exit, compare with flat
ev('globalThis.__cube3d.scene.setView({pitch:0, zoomDepth:0}); globalThis.__cube3d.scene.yaw = 0; await sleep(300); globalThis.__cube3d.scene.exit({animate:false}); await sleep(600); return 1')
D = snap('m1_after')
d2 = np.abs(A - D).sum(axis=2)
print('after exit diff vs flat: body', int((d2[40:] > 30).sum()), 'bar', int((d2[:40] > 30).sum()))
after = rects(); print('rects after:', after)
print('geometry identical before/during/after:', [x[:5] for x in before] == [x[:5] for x in during] == [x[:5] for x in after])
print('ws index/parents after:', [(x[0], x[5], x[6]) for x in after])
print('vis after:', ev('return global.get_window_actors().map(a=>[a.meta_window.title,a.visible])')['out'])
