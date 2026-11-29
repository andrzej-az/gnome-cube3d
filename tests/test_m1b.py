import json, glob, time
import numpy as np
from m0 import ev, S
from test_rot import shot, centroid

def probe_lines(): 
    return {p.split('probe_')[1][:1]: [l for l in open(p).read().splitlines() if not l.startswith('tick')] for p in sorted(glob.glob(S+'/probe_?.log'))}

# 1) animated enter/exit through the public toggle()
r = ev('''const c=globalThis.__cube3d; const sc=c.scene;
const t0=GLib.get_monotonic_time(); c.toggle(); await sleep(150);
const mid=[sc._views[0].tilt.translation_z, sc._views[0].tilt.rotation_angle_x];
await sleep(700); const open=[sc.isOpen, sc._views[0].tilt.translation_z, sc._views[0].tilt.rotation_angle_x];
c.toggle(); await sleep(150); const mid2=[sc._views[0].tilt.translation_z, sc._views[0].tilt.rotation_angle_x]; await sleep(900);
return {mid, open, mid2, closed: !sc.isOpen}''')
print('animated enter/exit:', json.dumps(r.get('out')), r.get('error',''))

# 2) input on the front face while the cube is open, zoomed out + tilted
ev('globalThis.__cube3d.scene.enter({animate:false}); const s=globalThis.__cube3d.scene; s.setView({pitch:14, zoomDepth:1100}); await sleep(600); return 1')
img = shot('m1_input')
before = {k: len(v) for k, v in probe_lines().items()}
# red markers of front-face windows; click the first red blob centroid
c = centroid(img, (255,0,0), tol=60)
print('red blob centroid (screen):', c)
ev(f'''ptr.notify_absolute_motion(us(),{round(c[0])},{round(c[1])}); await sleep(300);
ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.PRESSED); await sleep(80);
ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.RELEASED); await sleep(300); return 1''')
for k, v in probe_lines().items():
    new = v[before[k]:]
    if new: print('probe', k, '->', new)

# 3) enable/disable x10, with cube open, and check for leaks
r = ev('''const uuid="cube3d@andrzej-az.github.io"; const em=Main.extensionManager;
const count=()=>[global.window_group.get_parent().get_n_children(), global.stage.get_n_children(), global.window_group.get_n_children()];
globalThis.__cube3d.scene.exit({animate:false}); await sleep(300);
const c0=count(); const log=[];
for(let i=0;i<10;i++){ em.disableExtension(uuid); await sleep(100); em.enableExtension(uuid); await sleep(300);
  globalThis.__cube3d.scene.enter({animate:false}); await sleep(100);
  if(i%2) {em.disableExtension(uuid); await sleep(100); em.enableExtension(uuid); await sleep(300);}  // disable while open
}
globalThis.__cube3d.scene.destroy(); await sleep(200);
return {before:c0, after:count(), actors:global.get_window_actors().map(a=>[a.meta_window.title,a.get_parent().toString().split(" ")[1], a.visible])}''', 60)
print('enable/disable x10:', json.dumps(r.get('out')), r.get('error',''))
