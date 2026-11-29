# Cube3D version of monitor-workspaces/tests/test_overview_static.py.
# In the Overview, scrolling through the workspaces of monitor 1 must leave monitor 2 still:
# no movement of its workspace strip, its thumbnails or its windows, frame by frame, and no
# change in its picture.
#   cd ../cube3d/spike && M0_MONITORS="1280x800 1280x800" M0_LINK_SRC=<this>/extension/monitor-workspaces@az.local ./restart.sh
#   python3 <this>/tests/test_overview_static.py [filter-on|filter-off]
import sys, os
import numpy as np
from m0 import ev, S
from test_rot import shot
mode = 'cube3d'
def crit(): return sum(1 for l in open(S+'/shell.log') if 'CRITICAL' in l or 'JS ERROR' in l)
for i in range(3): ev('Main.overview.hide(); await sleep(800); return 1')
c0 = crit()
H = '''const c3=globalThis.__cube3d; const sets=c3.sets; const s=c3._settings; const wm=global.workspace_manager;
const a=t=>global.get_window_actors().find(x=>x.meta_window.title.startsWith(t)); const w=t=>a(t).meta_window;
'''
def q(code, t=60):
    r = ev(H+code, t); return r.get('out', r)
print('setup:', q('''c3._settings.set_boolean("animate-switching", false); new Gio.Settings({schema_id:"org.gnome.mutter"}).set_boolean("workspaces-only-on-primary", false); await sleep(400);
s.set_boolean("separate-workspaces", true); await sleep(4000); w("WinC").move_to_monitor(1); await sleep(800); Main.overview.show(); await sleep(2500); return {cur:sets._current, filter:!!c3._overviewFilter}'''))
def still(scroll_mon):
    other = 1 - scroll_mon
    lo, hi = other * 1280, other * 1280 + 1280
    # pixels: the workspace strip only (not the top bar, whose workspace dots follow GNOME's global active
    # workspace, nor notifications and panels); the thumbnails and their highlight are checked by position
    y0, y1 = 120, 740
    before = shot('static_before')[y0:y1, lo:hi]
    cur0 = q('return sets._current')
    r = q(f'''
const watched=[]; const walk=x=>{{ for(const c of x.get_children()){{ const n=c.constructor.name;
  const [px]=c.get_transformed_position(); const mine=px>={lo} && px<{hi} && c.is_mapped();
  if(["Workspace","WorkspaceThumbnail","WindowPreview","ThumbnailsBox"].includes(n) && mine) watched.push(c);
  if(n==="ThumbnailsBox" && c._indicator && mine) watched.push(c._indicator);
  walk(c); }} }};
walk(Main.layoutManager.overviewGroup);
const key=c=>{{ const [x,y]=c.get_transformed_position(); const [w,h]=c.get_transformed_size(); return [Math.round(x),Math.round(y),Math.round(w),Math.round(h),c.visible?1:0,Math.round(c.opacity)].join(","); }};
const base=watched.map(key); const changes=new Map(); let frames=0;
const id=global.stage.connect("after-paint",()=>{{ frames++; watched.forEach((c,i)=>{{ if(c.get_stage()){{ const k=key(c); if(k!==base[i]) changes.set(c.constructor.name+"#"+i, [base[i], k]); }} }}); }});
ptr.notify_absolute_motion(us(),{scroll_mon*1280+600},400); await sleep(300);
ptr.notify_discrete_scroll(us(),Clutter.ScrollDirection.DOWN,Clutter.ScrollSource.WHEEL,false); await sleep(1200);
global.stage.disconnect(id);
return {{cur:sets._current, watched:watched.length, frames, moved:[...changes].slice(0,6)}}''')
    after = shot('static_after')[y0:y1, lo:hi]
    diff = int((np.abs(after - before).sum(axis=2) > 30).sum())
    switched = r['cur'][scroll_mon] != cur0[scroll_mon] and r['cur'][other] == cur0[other]
    ok = r['watched'] > 0 and not r['moved'] and diff == 0 and switched
    print(f'wheel on monitor {scroll_mon+1}:', r, '| monitor', other+1, 'changed pixels', diff)
    print(('PASS' if ok else 'FAIL'), mode, f'- monitor {other+1} still while monitor {scroll_mon+1} scrolls')
    return ok
results = [still(0), still(1)]
print('criticals', crit() - c0)
q('Main.overview.hide(); await sleep(800); return 1')
print(f'{sum(results)}/2 passed')
