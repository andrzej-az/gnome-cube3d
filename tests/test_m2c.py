import json, time, glob
from m0 import ev, S
from test_rot import shot, centroid
def state():
    return ev('''const s=globalThis.__cube3d.scene; const wm=global.workspace_manager;
return {yaw:Math.round(s.yaw*10)/10, ws:wm.get_active_workspace_index(), face:s.currentFace}''')['out']
def find_empty(face_index):
    return ev(f'''const s=globalThis.__cube3d.scene; const out=[];
for(let y=60;y<760;y+=10) for(let x=20;x<1260;x+=10){{ const a=global.stage.get_actor_at_pos(Clutter.PickMode.REACTIVE,x,y);
 if(a && a.toString().includes("ClutterClone") && a.get_parent()?.name==="cube3d-face-{face_index}") out.push([x,y]); }}
return out.length?out[Math.floor(out.length/2)]:null''')['out']
def drag(x0, y0, dx, steps=10, step_ms=30):
    ev(f'''ptr.notify_absolute_motion(us(),{x0},{y0}); await sleep(150);
ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.PRESSED); await sleep(60);
for(let i=1;i<={steps};i++){{ptr.notify_absolute_motion(us(),{x0}+i*{dx/steps},{y0}); await sleep({step_ms});}}
ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.RELEASED); await sleep(1300); return 1''')
def click(x, y):
    ev(f'''ptr.notify_absolute_motion(us(),{x},{y}); await sleep(200);
ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.PRESSED); await sleep(60);
ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.RELEASED); await sleep(1000); return 1''')
def go(w):
    ev(f'global.workspace_manager.get_workspace_by_index({w}).activate(global.get_current_time()); await sleep(900); return 1')

def setyaw(y):
    ev(f'const s=globalThis.__cube3d.scene; s.stopAnimation(); s.yaw={y}; await sleep(500); return 1')
print('--- click on empty area of a side face rotates to it')
go(0); setyaw(40); print('   start', state())
p = find_empty(1); print('   empty point on face 1:', p)
click(p[0], p[1]); print('  ', state(), '(expect face 1, ws 1)')
go(0); setyaw(-40); p = find_empty(3); print('   empty point on face 3:', p)
click(p[0], p[1]); print('  ', state(), '(expect face -1, ws 3: shortest, backwards)')

print('--- click a WINDOW on a side face: rotates AND the click reaches the window')
go(0); setyaw(40)
def lines(k): return open(f'{S}/probe_{k}.log').read().splitlines()
nB = len(lines('B'))
r = ev('''const t=global.get_window_actors().find(a=>a.meta_window.title.startsWith("WinB"));
const v=t.get_children()[0].get_abs_allocation_vertices(); return [(v[0].x+v[3].x)/2,(v[0].y+v[3].y)/2, t.get_parent().name, t.visible]''')['out']
print('   WinB centre on screen:', r)
click(round(r[0]), round(r[1])); st = state()
new = [l for l in lines('B')[nB:] if not l.startswith('tick')]
print('  ', st, '| WinB got:', new[:4], '| focus:', ev('return global.display.focus_window?.title')['out'])
print('--- click window on FRONT face just passes through (no rotation)')
nB = len(lines('B')); s0 = state()
r = ev('''const t=global.get_window_actors().find(a=>a.meta_window.title.startsWith("WinB")); const v=t.get_children()[0].get_abs_allocation_vertices(); return [(v[0].x+v[3].x)/2,(v[0].y+v[3].y)/2]''')['out']
click(round(r[0]), round(r[1])); print('  ', s0, '->', state(), '| WinB got:', [l for l in lines('B')[nB:] if l.startswith('press')])
