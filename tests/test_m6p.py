import numpy as np
from m0 import ev, S
from test_rot import shot
from m4lib import combo
def crit(): return sum(1 for l in open(S+'/shell.log') if 'CRITICAL' in l)
ev('Main.overview.hide(); await sleep(900); return 1')
for i in range(2): ev('Main.overview.hide(); await sleep(700); return 1')
c0 = crit()
print('monitors', ev('return Main.layoutManager.monitors.map(m=>[m.x,m.width,m.height])')['out'])
# put WinC on the secondary monitor, a marker widget on the secondary wallpaper area
ev('''const w=global.get_window_actors().find(a=>a.meta_window.title.startsWith("WinC")).meta_window; w.move_to_monitor(1); await sleep(600);
const w2=global.get_window_actors().map(a=>[a.meta_window.title,a.meta_window.get_monitor()]); return w2''')
print(ev('return global.get_window_actors().map(a=>[a.meta_window.title,a.meta_window.get_monitor(),a.meta_window.is_on_all_workspaces()])')['out'])
flat = shot('m6p_flat')
r = ev('globalThis.__cube3d.enter({animate:false}); await sleep(900); const s=globalThis.__cube3d.scene; return [s.isOpen, s.faceCount, s._moved.length]')
print('opened (isOpen, faces, adopted windows):', r['out'])
opened = shot('m6p_open')
print('cube open at 1:1 vs flat desktop, differing px:', int((np.abs(flat-opened).sum(axis=2)>30).sum()), ' (secondary half:', int((np.abs(flat-opened)[:,1280:].sum(axis=2)>30).sum()),')')
ev('globalThis.__cube3d.scene.zoomTo(globalThis.__cube3d.scene.zoomMax*0.8); await sleep(900); globalThis.__cube3d.scene.rotateBy(1); await sleep(900); return 1')
shot('m6p_zoomed')
print('zoomMax', ev('return Math.round(globalThis.__cube3d.scene.zoomMax)')['out'])
# window crossing monitors while open: move WinB (primary) to monitor 1 and back
r = ev('''const e=globalThis.__cube3d, s=e.scene; const w=global.get_window_actors().find(a=>a.meta_window.title.startsWith("WinB")); const n0=s._moved.length;
w.meta_window.move_to_monitor(1); await sleep(700); const n1=s._moved.length, par1=w.get_parent()===global.window_group;
w.meta_window.move_to_monitor(0); await sleep(700); const n2=s._moved.length, par2=w.get_parent()===global.window_group;
return [n0,n1,par1,n2,par2]''')
print('adopted before / after leaving / flat-in-window_group / after returning / flat:', r['out'])
# input on the secondary monitor must not start a cube drag; pointer on the primary does
r = ev('''const s=globalThis.__cube3d.scene; const inp=globalThis.__cube3d._input; return [s.containsPoint(300,300), s.containsPoint(1500,300), !!inp]''')
print('containsPoint primary / secondary / input layer exists:', r['out'])
ev('globalThis.__cube3d.exit({animate:false}); await sleep(900); return 1')
print('closed', ev('return globalThis.__cube3d.scene.isOpen')['out'], ' criticals:', crit()-c0)
