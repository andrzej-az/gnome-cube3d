import numpy as np
from m0 import ev, S
from test_rot import shot
def crit(): return sum(1 for l in open(S+'/shell.log') if 'CRITICAL' in l or 'JS ERROR' in l)
for i in range(3): ev('Main.overview.hide(); await sleep(800); return 1')
ev('''new Gio.Settings({schema_id:"org.gnome.mutter"}).set_boolean("workspaces-only-on-primary", false); new Gio.Settings({schema_id:"org.gnome.mutter"}).set_boolean("dynamic-workspaces", false); await sleep(500);
const wm=global.workspace_manager; while(wm.get_n_workspaces()<4) wm.append_new_workspace(false, global.get_current_time()); await sleep(400);
const f=t=>global.get_window_actors().find(a=>a.meta_window.title.startsWith(t)).meta_window;
f("WinB").change_workspace_by_index(1,false); f("WinC").change_workspace_by_index(2,false); await sleep(400);
f("WinB").move_to_monitor(1); await sleep(500); wm.get_workspace_by_index(0).activate(global.get_current_time()); await sleep(800); return 1''')
c0=crit()
ev('globalThis.__cube3d._settings.set_string("cube-mode","panorama"); return 1')
flat=shot('pano_flat')
ev('globalThis.__cube3d.enter({animate:false}); await sleep(900); return 1')
op=shot('pano_open_flat'); print('panorama open at 1:1 vs flat desktop:', int((np.abs(flat-op).sum(axis=2)>30).sum()), 'px')
def info(): return ev('''const s=globalThis.__cube3d.scene; return {zoom:Math.round(s.zoom), yaw:Math.round(s.yaw), offsets:s._views.map(v=>v.offset), rootAngles:s._views.map(v=>Math.round(v.root.rotation_angle_y)), fronts:s._views.map(v=>s._frontOf(v)), activeWs:global.workspace_manager.get_active_workspace_index()}''')['out']
print('flat:', info())
ev('const s=globalThis.__cube3d.scene; s.zoomTo(s.zoomMax*0.5); await sleep(900); return 1')
print('zoomed out:', info()); shot('pano_zoomed')
# click on the window of monitor 2 (workspace 1): the panorama scrolls so that workspace 1 is the active one
r=ev('''const wb=global.get_window_actors().find(a=>a.meta_window.title.startsWith("WinB")); const q=wb.get_abs_allocation_vertices(); return [Math.round((q[0].x+q[3].x)/2), Math.round((q[0].y+q[3].y)/2), q[0].x>1280]''')
print('WinB (workspace 1, on monitor 2) at', r['out'])
x,y=r['out'][0],r['out'][1]
ev(f'''ptr.notify_absolute_motion(us(),{x},{y}); await sleep(300); ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.PRESSED); await sleep(100); ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.RELEASED); await sleep(1200); return 1''')
print('after click:', info(), 'focus', ev('return global.display.focus_window?.title')['out'])
ev('globalThis.__cube3d.exit(); await sleep(1500); return 1')
print('closed:', ev('return [globalThis.__cube3d.scene.isOpen, global.workspace_manager.get_active_workspace_index()]')['out'], 'errors', crit()-c0)
