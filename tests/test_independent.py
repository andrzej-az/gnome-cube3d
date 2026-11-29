from m0 import ev, S
from m4lib import combo
from test_rot import shot
CTRL, ALT, RIGHT = 0xffe3, 0xffe9, 0xff53
def crit(): return sum(1 for l in open(S+'/shell.log') if 'CRITICAL' in l or 'JS ERROR' in l)
for i in range(3): ev('Main.overview.hide(); await sleep(800); return 1')
ev('''new Gio.Settings({schema_id:"org.gnome.mutter"}).set_boolean("workspaces-only-on-primary", false); new Gio.Settings({schema_id:"org.gnome.mutter"}).set_boolean("dynamic-workspaces", false); await sleep(500);
const wm=global.workspace_manager; while(wm.get_n_workspaces()<4) wm.append_new_workspace(false, global.get_current_time()); await sleep(400);
const f=t=>global.get_window_actors().find(a=>a.meta_window.title.startsWith(t)).meta_window;
f("WinB").change_workspace_by_index(1,false); f("WinC").change_workspace_by_index(2,false); await sleep(400);
f("WinB").move_to_monitor(1); await sleep(500); wm.get_workspace_by_index(0).activate(global.get_current_time()); await sleep(800);
globalThis.__cube3d._settings.set_string("cube-mode","independent"); return 1''')
c0=crit()
def info(): return ev('''const s=globalThis.__cube3d.scene; return {focus:s._views.findIndex(v=>v.root===s._root), yaws:s._views.map(v=>Math.round(-v.root.rotation_angle_y)), fronts:s._views.map(v=>s._frontOf(v)), activeWs:global.workspace_manager.get_active_workspace_index(), zoom:Math.round(s.zoom), independent:s.independent}''')['out']
ev('const e=globalThis.__cube3d; e.enter({animate:false}); await sleep(900); const s=e.scene; s.zoomTo(s.zoomMax*0.55); await sleep(900); return 1')
print('open:', info())
# 1 drag on monitor 2 (empty area of its cube) to the left: only that cube turns
r=ev('''let pt=null; const s=globalThis.__cube3d.scene;
const m2=Main.layoutManager.monitors[1]; for (let y=m2.y+60;y<m2.y+m2.height-40 && !pt;y+=10) for (let x=m2.x+20;x<m2.x+m2.width-20 && !pt;x+=10) { const a=global.stage.get_actor_at_pos(Clutter.PickMode.REACTIVE,x,y); if (a && a.toString().includes("ClutterClone") && a.get_parent()?.name?.startsWith("cube3d-face-")) pt=[x,y]; }
return pt''')['out']
x,y=r
ev(f'''ptr.notify_absolute_motion(us(),{x},{y}); await sleep(200); ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.PRESSED); await sleep(100);
for (let dx=0; dx>=-640; dx-=40) {{ ptr.notify_absolute_motion(us(),{x}+dx,{y}); await sleep(40); }}
ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.RELEASED); await sleep(1200); return 1''')
print('1 drag on monitor 2:', info())
# 2 shortcut with the pointer over monitor 1: only that cube turns
ev('ptr.notify_absolute_motion(us(),300,300); await sleep(300); return 1')
combo([CTRL, ALT, RIGHT], 1200)
print('2 Ctrl+Alt+Right, pointer on monitor 1:', info())
shot('independent_two_faces')
# 3 click on a window that is on a non-live front face
r=ev('''const wa=global.get_window_actors().find(a=>a.meta_window.title.startsWith("WinB")); const q=wa.get_abs_allocation_vertices(); const s=globalThis.__cube3d.scene; return [Math.round((q[0].x+q[3].x)/2), Math.round((q[0].y+q[3].y)/2), s._winByActor.get(wa)?.face?.index, s._winByActor.get(wa)?.face?.view===s._views[1]]''')['out']
print('   WinB (workspace 1, monitor 2) at', r)
ev(f'''ptr.notify_absolute_motion(us(),{r[0]},{r[1]}); await sleep(300); ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.PRESSED); await sleep(100); ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.RELEASED); await sleep(1200); return 1''')
print('3 click on WinB:', info(), 'focus window', ev('return global.display.focus_window?.title')['out'])
# 4 close: every cube goes home to the active workspace
ev('globalThis.__cube3d.exit(); await sleep(1800); return 1')
print('4 closed:', ev('return [globalThis.__cube3d.scene.isOpen, global.workspace_manager.get_active_workspace_index()]')['out'], 'criticals', crit()-c0)
