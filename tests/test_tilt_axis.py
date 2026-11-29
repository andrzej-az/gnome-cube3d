# The tilt must tip the cube about the screen's x axis at every yaw (it used to roll the cube
# sideways when another workspace was in front).
from m0 import ev, S
def crit(): return sum(1 for l in open(S+'/shell.log') if 'CRITICAL' in l or 'JS ERROR' in l)
for i in range(3): ev('Main.overview.hide(); await sleep(700); return 1')
c0=crit()
r=ev('''const e=globalThis.__cube3d, s=e.scene; if (s.isOpen) { e.exit({animate:false}); await sleep(700); }
e.enter({animate:false}); await sleep(900); s.stopAnimation();
const out=[]; 
for (const yaw of [0,90,180,270,45]) { s.yaw=yaw; s.setView({pitch:25, zoomDepth:400}); await sleep(250);
  const f=s._views[0].faces.find(f=>Math.abs(((f.index*s.theta-yaw+540)%360)-180)<1) ;
  const v=f? f.actor.get_abs_allocation_vertices():null;
  out.push([yaw, v? Math.round(Math.abs(v[0].y-v[1].y)):'-', v? Math.round(v[0].y):'-']); }
e.exit({animate:false}); return out''', 60)
print('yaw, |top-left.y - top-right.y| of the front face (0 = no roll), top y:', r.get('out', r))
print('errors', crit()-c0)
