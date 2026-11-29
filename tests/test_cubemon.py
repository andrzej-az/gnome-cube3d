import numpy as np
from m0 import ev, S
from test_rot import shot
def crit(): return sum(1 for l in open(S+'/shell.log') if 'CRITICAL' in l or 'JS ERROR' in l)
def lines(n): return open(f'{S}/probe_{n}.log').read().splitlines()
for i in range(3): ev('Main.overview.hide(); await sleep(800); return 1')
c0=crit()
H='''const a=t=>global.get_window_actors().find(x=>x.meta_window.title.startsWith(t)); const w=t=>a(t).meta_window; const wm=global.workspace_manager; const e=globalThis.__cube3d; const s=e.scene;
const info=()=>({open:s.isOpen, views:s._views.map(v=>v.index), lead:s._leadMon?.index, adopted:s._moved.map(m=>m.actor.meta_window.title), parent:Object.fromEntries(["WinA","WinB","WinC"].map(t=>[t, a(t).get_parent()===global.window_group]))});
'''
def q(code,t=60):
    r=ev(H+code,t); return r.get('out',r)
q('new Gio.Settings({schema_id:"org.gnome.mutter"}).set_boolean("workspaces-only-on-primary", false); await sleep(600); w("WinB").move_to_monitor(1); w("WinC").move_to_monitor(1); await sleep(900); return 1')
flat=shot('cm_flat')
for mode, ptr in (('primary',(1900,300)),('pointer',(1900,300)),('pointer',(300,300)),('all',(300,300))):
    q(f'if (s.isOpen) {{ e.exit({{animate:false}}); await sleep(700); }} e._settings.set_string("cube-monitors","{mode}"); ptr.notify_absolute_motion(us(),{ptr[0]},{ptr[1]}); await sleep(400); e.enter({{animate:false}}); await sleep(1000); return 1')
    print(f'cube-monitors={mode}, pointer on monitor {1 if ptr[0]<1280 else 2}:', q('return info()'))
    if mode=='primary':
        op=shot('cm_open'); print('   1:1 vs flat desktop:', int((np.abs(flat-op).sum(axis=2)>30).sum()), 'px')
        q('s.zoomTo(s.zoomMax*0.5); await sleep(900); return 1'); shot('cm_primary_zoom')
        n0=len(lines('B'))
        r=q('const q=a("WinB").get_abs_allocation_vertices(); return [Math.round((q[0].x+q[3].x)/2), Math.round((q[0].y+q[3].y)/2)]')
        q(f'ptr.notify_absolute_motion(us(),{r[0]},{r[1]}); await sleep(300); ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.PRESSED); await sleep(100); ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.RELEASED); await sleep(500); return 1')
        print('   click on the window of the monitor without a cube: app got', [l for l in lines('B')[n0:] if l.startswith(('press','release'))])
        # a window dragged to the cube's monitor is adopted, dragged away is released
        print('   WinB moved to monitor 1:', q('w("WinB").move_to_monitor(0); await sleep(700); return info()'))
        print('   and back:', q('w("WinB").move_to_monitor(1); await sleep(700); return info()'))
    if mode=='pointer' and ptr[0]>1280: shot('cm_pointer_m2')
print('criticals', crit()-c0)
