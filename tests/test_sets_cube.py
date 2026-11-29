from m0 import ev, S
from m4lib import combo
from test_rot import shot
CTRL, ALT, RIGHT = 0xffe3, 0xffe9, 0xff53
def crit(): return sum(1 for l in open(S+'/shell.log') if 'CRITICAL' in l or 'JS ERROR' in l)
for i in range(3): ev('Main.overview.hide(); await sleep(800); return 1')
c0=crit()
H='''const a=t=>global.get_window_actors().find(x=>x.meta_window.title.startsWith(t)); const w=t=>a(t).meta_window; const wm=global.workspace_manager; const e=globalThis.__cube3d; const sets=e.sets; const s=e.scene;
const vis=()=>Object.fromEntries(["WinA","WinB","WinC"].map(t=>[t, a(t).visible]));
const cube=()=>s.isOpen?{views:s._views.map(v=>({slot:v.slot, ws:v.wsList, yaw:Math.round(-v.root.rotation_angle_y), front:s._frontOf(v), faceWs:v.faces.slice(0,s._geom.F).map(f=>f.ws)})), focus:s._views.findIndex(v=>v.root===s._root), F:s._geom.F, N:s._geom.N}:null;
const st=()=>({active:wm.get_active_workspace_index(), current:sets._current, focusSlot:sets._focusK, vis:vis()});
'''
def q(code, t=60):
    r=ev(H+code, t); return r.get('out', r)
q('new Gio.Settings({schema_id:"org.gnome.mutter"}).set_boolean("workspaces-only-on-primary", false); await sleep(600); e._settings.set_boolean("separate-workspaces", true); await sleep(3500); return 1')
q('w("WinB").move_to_monitor(1); w("WinC").move_to_monitor(1); await sleep(900); sets.moveWindow(w("WinC"), 1); await sleep(700); return 1')
print('setup:', q('return st()'))
q('e.enter({animate:false}); await sleep(1000); s.zoomTo(s.zoomMax*0.55); await sleep(900); return 1')
print('cube open:', q('return cube()'))
shot('sc_open')
# drag on monitor 2: its cube turns by one face; the monitor's current workspace follows
r=q('''let pt=null; const m2=Main.layoutManager.monitors[1]; for (let y=m2.y+60;y<m2.y+m2.height-40 && !pt;y+=10) for (let x=m2.x+20;x<m2.x+m2.width-20 && !pt;x+=10) { const h=global.stage.get_actor_at_pos(Clutter.PickMode.REACTIVE,x,y); if (h && h.toString().includes("ClutterClone") && h.get_parent()?.name?.startsWith("cube3d-face-")) pt=[x,y]; } return pt''')
x,y=r
q(f'''ptr.notify_absolute_motion(us(),{x},{y}); await sleep(200); ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.PRESSED); await sleep(100);
for (let dx=0; dx>=-480; dx-=40) {{ ptr.notify_absolute_motion(us(),{x}+dx,{y}); await sleep(40); }}
ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.RELEASED); await sleep(1300); return 1''')
print('after dragging cube 2:', q('return {...st(), cube:cube()}'))
shot('sc_drag2')
# shortcut with the pointer on monitor 1 turns cube 1 only
ev('ptr.notify_absolute_motion(us(),300,300); await sleep(300); return 1')
combo([CTRL, ALT, RIGHT], 1300)
print('Ctrl+Alt+Right, pointer on monitor 1:', q('return {...st(), cube:cube()}'))
# close the cube: both monitors keep their own workspace
q('e.exit(); await sleep(1800); return 1')
print('closed:', q('return {...st(), open:s.isOpen}'))
print('criticals', crit()-c0)
