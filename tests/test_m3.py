import json, time, glob
import numpy as np
from m0 import ev, S
from test_rot import shot, centroid
CTRL, ALT = 0xffe3, 0xffe9
MINUS, EQUAL = 0x2d, 0x3d
def combo(k):
    ev(f'''const ks=[{CTRL},{ALT},{k}]; for(const k of ks){{kbd.notify_keyval(us(),k,Clutter.KeyState.PRESSED); await sleep(30);}} await sleep(60); for(const k of [...ks].reverse()){{kbd.notify_keyval(us(),k,Clutter.KeyState.RELEASED); await sleep(30);}} await sleep(450); return 1''')
def view():
    return ev('''const s=globalThis.__cube3d.scene; return {zoom:Math.round(s.zoom), max:Math.round(s.zoomMax), pitch:Math.round(s.pitch*10)/10, rotX:Math.round(s._views[0].tilt.rotation_angle_x*10)/10, tz:Math.round(s._views[0].tilt.translation_z), fovy:global.stage.perspective.fovy, open:s.isOpen}''')['out']
def find_empty(face_index):
    return ev(f'''const out=[]; for(let y=60;y<760;y+=10) for(let x=20;x<1260;x+=10){{ const a=global.stage.get_actor_at_pos(Clutter.PickMode.REACTIVE,x,y);
 if(a && a.toString().includes("ClutterClone") && a.get_parent()?.name==="cube3d-face-{face_index}") out.push([x,y]); }}
return out.length?out[Math.floor(out.length/2)]:null''')['out']

# flat reference (cube closed), settle
ev('const e=globalThis.__cube3d; e.exit({animate:false}); Main.overview.hide(); await sleep(1500); return 1')
A = shot('m3_flat')

print('--- T1 zoom 0 is the flat desktop, whatever the tilt')
for pitch in (0, 30, 80):
    ev(f'globalThis.__cube3d.enter({{animate:false}}); const s=globalThis.__cube3d.scene; s.setView({{pitch:{pitch}, zoomDepth:0}}); await sleep(700); return 1')
    B = shot('m3_zero'); d = (np.abs(A-B).sum(axis=2) > 30)
    print(f'   user pitch {pitch}: differing pixels vs flat = {int(d[40:].sum())} (body), {int(d[:40].sum())} (bar)', view())
    ev('globalThis.__cube3d.exit({animate:false}); await sleep(600); return 1')

print('--- T2/T3 keys: zoom out x10 (clamps), zoom in x10 (clamps at 1:1); FOV must not change')
ev('globalThis.__cube3d.enter({animate:false}); globalThis.__cube3d.scene.setView({pitch:12, zoomDepth:0}); globalThis.__cube3d.scene._zoomTarget=0; await sleep(500); return 1')
v0 = view(); print('   start', v0)
zs=[]
for i in range(10): combo(MINUS); zs.append(view()['zoom'])
print('   out:', zs)
vmax = view(); print('   at max:', vmax)
zs=[]
for i in range(10): combo(EQUAL); zs.append(view()['zoom'])
print('   in: ', zs)
print('   end  ', view(), '| fovy unchanged:', view()['fovy'] == v0['fovy'], '| translation_z == -zoom:', view()['tz'] == -view()['zoom'])

print('--- T4 wheel over empty area')
ev('globalThis.__cube3d.scene.setView({pitch:12, zoomDepth:0}); globalThis.__cube3d.scene.yaw=40; await sleep(500); return 1')
p = find_empty(0) or find_empty(1); print('   empty point', p)
ev(f'ptr.notify_absolute_motion(us(),{p[0]},{p[1]}); await sleep(300); return 1')
seq=[]
for d in ('DOWN','DOWN','DOWN','UP'):
    ev(f'ptr.notify_discrete_scroll(us(), Clutter.ScrollDirection.{d}, Clutter.ScrollSource.WHEEL, Clutter.ScrollFlags.NONE); await sleep(450); return 1'); seq.append((d, view()['zoom']))
print('   wheel:', seq)

print('--- T5 whole cube fits at max zoom (projected corners of all visible faces)')
for yaw in (0, 20, 45):
    ev(f'const s=globalThis.__cube3d.scene; s.stopAnimation(); s.setView({{pitch:12, zoomDepth:s.zoomMax}}); s.yaw={yaw}; await sleep(600); return 1')
    r = ev('''const s=globalThis.__cube3d.scene; let b=[1e9,1e9,-1e9,-1e9];
for(const f of s.faces){ if(f.actor.opacity===0) continue; const bg=f.actor.get_first_child(); const v=bg.get_abs_allocation_vertices();
 for(const p of v){b=[Math.min(b[0],p.x),Math.min(b[1],p.y),Math.max(b[2],p.x),Math.max(b[3],p.y)];} }
return b.map(Math.round)''')['out']
    print(f'   yaw {yaw}: bbox {r} within 1280x800; margins L{r[0]} T{r[1]} R{1280-r[2]} B{800-r[3]}')
shot('m3_max_yaw45')
ev('const s=globalThis.__cube3d.scene; s.setView({pitch:12, zoomDepth:s.zoomMax*0.5}); s.yaw=0; await sleep(600); return 1'); shot('m3_mid')

print('--- T6 pitch drag (vertical): +200px, clamp at 90, spring back')
ev('const s=globalThis.__cube3d.scene; s.stopAnimation(); s.yaw=0; s.setView({pitch:12, zoomDepth:s.zoomMax*0.6}); await sleep(500); return 1')
p = find_empty(0); print('   empty point', p)
def vdrag(x, y, dy, hold):
    r = ev(f'''ptr.notify_absolute_motion(us(),{x},{y}); await sleep(200);
ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.PRESSED); await sleep(60);
for(let i=1;i<=10;i++){{ptr.notify_absolute_motion(us(),{x},{y}+i*{dy/10}); await sleep(50);}}
await sleep(100); const s=globalThis.__cube3d.scene; const mid=[Math.round(s.pitch*10)/10, Math.round(s._views[0].tilt.rotation_angle_x*10)/10, Math.round(s.yaw*10)/10];
{'' if hold else 'ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.RELEASED); await sleep(900);'}
return {{mid, after:[Math.round(s.pitch*10)/10, Math.round(s.yaw*10)/10]}}''')
    return r['out']
print('   +200px:', vdrag(p[0], p[1], 200, False), '(mid = [pitch, applied, yaw] while held; after release)')
print('   -300px (up, much):', vdrag(p[0], p[1], -300, False))
print('   +900px clamp:', vdrag(p[0], 40, 700, False))

print('--- T7 auto-flatten: zooming in to 1:1 leaves cube mode')
r = ev('''const e=globalThis.__cube3d; const st=e._settings; st.set_boolean("auto-flatten", true);
const s=e.scene; s.setView({pitch:12, zoomDepth:s.zoomMax*0.1}); s._zoomTarget=s.zoom; await sleep(300);
s.zoomBy(-1); await sleep(900); const out={open:s.isOpen, parent:global.get_window_actors()[0].get_parent().toString().split(" ")[1]};
st.set_boolean("auto-flatten", false); return out''')
print('  ', r['out'])
ev('Main.overview.hide(); await sleep(800); return 1')
C = shot('m3_after_flatten'); d = (np.abs(A-C).sum(axis=2) > 30); print('   desktop after auto-flatten vs original flat:', int(d[40:].sum()), 'px body')

print('--- T8 front-window click at mid zoom + tilt passes through; wheel over empty area still zooms')
ev('globalThis.__cube3d.enter({animate:false}); const s=globalThis.__cube3d.scene; s.setView({pitch:12, zoomDepth:s.zoomMax*0.5}); s.yaw=0; await sleep(700); return 1')
def lines(k): return open(f'{S}/probe_{k}.log').read().splitlines()
nA=len(lines('A'))
r = ev('''const t=global.get_window_actors().find(a=>a.meta_window.title.startsWith("WinA")); const v=t.get_children()[0].get_abs_allocation_vertices(); return [(v[0].x+v[3].x)/2,(v[0].y+v[3].y)/2]''')['out']
ev(f'''ptr.notify_absolute_motion(us(),{r[0]-20},{r[1]}); await sleep(250); ptr.notify_absolute_motion(us(),{r[0]},{r[1]}); await sleep(250);
ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.PRESSED); await sleep(60); ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.RELEASED); await sleep(500); return 1''')
print('   WinA got:', [l for l in lines('A')[nA:] if l.startswith('press')], '| view', view())
