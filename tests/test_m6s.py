import numpy as np
from m0 import ev, S
from test_rot import shot
from m4lib import combo
def crit(): return sum(1 for l in open(S+'/shell.log') if 'CRITICAL' in l)
def px(a,b,box=None):
    d=np.abs(a-b).sum(axis=2)>30
    return int(d.sum())
for i in range(3): ev('Main.overview.hide(); await sleep(800); return 1')
c0=crit()
ev('''new Gio.Settings({schema_id:"org.gnome.mutter"}).set_boolean("workspaces-only-on-primary", false); new Gio.Settings({schema_id:"org.gnome.mutter"}).set_boolean("dynamic-workspaces", false); await sleep(500);
const wm=global.workspace_manager; while(wm.get_n_workspaces()<4) wm.append_new_workspace(false, global.get_current_time()); await sleep(400);
const f=t=>global.get_window_actors().find(a=>a.meta_window.title.startsWith(t)).meta_window;
f("WinB").change_workspace_by_index(1,false); f("WinC").change_workspace_by_index(2,false); await sleep(400);
f("WinC").move_to_monitor(1); await sleep(500); wm.get_workspace_by_index(0).activate(global.get_current_time()); await sleep(800); return 1''')
for i in range(2): ev('Main.overview.hide(); await sleep(700); return 1')
print('windows:', ev('return global.get_window_actors().map(a=>[a.meta_window.title,a.meta_window.get_monitor(),a.meta_window.get_workspace().index(),a.meta_window.is_on_all_workspaces(), Math.round(a.x)])')['out'])
# a window straddling the border on workspace 0: WinA at x = 1100
ev('''const w=global.get_window_actors().find(a=>a.meta_window.title.startsWith("WinA")).meta_window; w.move_frame(true,1100,200); await sleep(600); return 1''')
print('WinA actor x/width/monitor:', ev('const a=global.get_window_actors().find(a=>a.meta_window.title.startsWith("WinA")); return [Math.round(a.x),Math.round(a.width),a.meta_window.get_monitor()]')['out'])
flat=shot('m6s_flat')
r=ev('globalThis.__cube3d.enter({animate:false}); await sleep(1000); const s=globalThis.__cube3d.scene; return [s.isOpen, s._spanning, s._views.length, s.faceCount, s._moved.length, s._views.map(v=>v.faces.reduce((n,f)=>n+f.windows.length,0)), s._views.map(v=>Math.round(v.geom.zoomMax))]')
print('open (isOpen, spanning, views, faces, adopted, real windows per view, zoomMax per view):', r['out'])
op=shot('m6s_open')
print('cube open at 1:1 vs flat desktop (whole stage):', px(flat,op), 'px; secondary half', px(flat[:,1280:],op[:,1280:]))
ev('const s=globalThis.__cube3d.scene; s.zoomTo(s.zoomMax*0.8); await sleep(900); s.rotateBy(1); await sleep(1000); return 1')
shot('m6s_zoom_ws1')
print('view state:', ev('const s=globalThis.__cube3d.scene; return [Math.round(s.yaw), s._views.map(v=>[Math.round(v.root.rotation_angle_y), Math.round(v.tilt.translation_z)])]')['out'])
ev('const s=globalThis.__cube3d.scene; s.rotateBy(1); await sleep(1000); return 1')
shot('m6s_zoom_ws2')
ev('globalThis.__cube3d.exit({animate:true}); await sleep(1500); return 1')
back=shot('m6s_closed')
print('closed, ws now', ev('return global.workspace_manager.get_active_workspace_index()')['out'], ' criticals:', crit()-c0)
