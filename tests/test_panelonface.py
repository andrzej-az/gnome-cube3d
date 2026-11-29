# With the cube open and still, the real panel is drawn on the front face exactly where its copy was,
# and is clickable there; the work area and the windows do not change. Run with or without
# EXTRA=dash-to-panel@jderose9.github.com:  python3 test_panelonface.py
import numpy as np
from m0 import ev, S
from test_rot import shot
def crit(): return sum(1 for l in open(S+'/shell.log') if 'CRITICAL' in l or 'JS ERROR' in l)
for i in range(3): ev('Main.overview.hide(); await sleep(800); return 1')
c0 = crit()
H = '''const c=globalThis.__cube3d; const sc=()=>c.scene;
const strut=()=>(Main.layoutManager._trackedActors??[]).filter(d=>d.affectsStruts).map(d=>d.actor);
const clock=()=>Main.panel.statusArea.dateMenu;
const center=a=>{ const v=sc()._realVertices ? sc()._realVertices(a).map(([x,y])=>({x,y})) : a.get_abs_allocation_vertices(); return [Math.round((v[0].x+v[3].x)/2), Math.round((v[0].y+v[3].y)/2)]; };
const pickIsPanel=([x,y])=>{ for(let a=global.stage.get_actor_at_pos(Clutter.PickMode.REACTIVE,x,y); a; a=a.get_parent()) { if(strut().includes(a)) return true; if((a.name||"").startsWith("cube3d")) return false; } return false; };
const wa=()=>{ const r=Main.layoutManager.getWorkAreaForMonitor(0); return [r.x,r.y,r.width,r.height]; };
const rects=()=>global.get_window_actors().filter(a=>/^Win/.test(a.meta_window.title)).map(a=>{ const r=a.meta_window.get_frame_rect(); return [r.x,r.y,r.width,r.height]; });
'''
def q(s, t=60):
    r = ev(H+s, t)
    if not r.get('ok'): print('ERROR', r.get('error', '')[:400])
    return r.get('out')
res = []
def check(name, ok): res.append(bool(ok)); print(('PASS ' if ok else 'FAIL ') + name)
before = q('const tops=strut().map(a=>{ let x=a; while(x.get_parent() && x.get_parent()!==Main.layoutManager.uiGroup) x=x.get_parent(); return x; }); return {wa:wa(), rects:rects(), tops:tops.map(x=>x.get_transform().to_float().map(v=>Math.round(v*100)/100))}')
r = q('c.toggle(); await sleep(2200); const a=strut()[0]; const v=sc()._realVertices(a); return {live:sc()._chromeLive, transformed:[sc()._chromeMoved?.size > 0], vertices:v, clock:center(clock()), wa:wa(), rects:rects()}')
print('open and still:', r)
check('the real panel is on the face (transformed) and live', r and r['live'] and all(r['transformed']))
check('the work area did not change', r and r['wa'] == before['wa'])
check('the windows did not move or resize', r and r['rects'] == before['rects'])
live_img = shot('onface_live')
q('const s=sc(); s._chromeFrozen=true; s._chromeLive=undefined; s._updateChromeLive(); await sleep(400); return 1')
copy_img = shot('onface_copy')
q('const s=sc(); s._chromeFrozen=false; s._chromeLive=undefined; s._updateChromeLive(); await sleep(400); return 1')
xs = [p[0] for p in r['vertices']]; ys = [p[1] for p in r['vertices']]
x0, x1, y0, y1 = max(0, min(xs) - 4), min(1280, max(xs) + 4), max(0, min(ys) - 4), min(800, max(ys) + 4)
d = np.abs(live_img[y0:y1, x0:x1] - copy_img[y0:y1, x0:x1]).sum(axis=2)
changed = int((d > 60).sum()); area = (y1 - y0) * (x1 - x0)
print(f'panel area {x1-x0}x{y1-y0}: pixels differing between the real panel and its copy: {changed} of {area}')
check('the real panel is drawn where its copy was (under 2% of its pixels differ)', changed < area * 0.02)
r = q('''const p=center(clock()); const picked=pickIsPanel(p); ptr.notify_absolute_motion(us(),p[0],p[1]); await sleep(300); ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.PRESSED); await sleep(80); ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.RELEASED); await sleep(800);
const opened=clock().menu.isOpen; clock().menu.close(); await sleep(400); return {at:p, picked, opened, open:sc().isOpen}''')
print('click on the clock on the face:', r)
check('a click on the clock where it is drawn on the face opens the calendar', r and r['picked'] and r['opened'] and r['open'])
r = q('sc().rotateBy(1); await sleep(120); const during={live:sc()._chromeLive, t:[sc()._chromeMoved?.size > 0], op:sc()._chromeState.map(s=>s.a.opacity)}; await sleep(1300); return {during, after:{live:sc()._chromeLive, wa:wa()}}')
print('turn:', r)
check('while turning the real panel is flat and hidden, after it it is on the new front face', r and not r['during']['live'] and not any(r['during']['t']) and all(o == 0 for o in r['during']['op']) and r['after']['live'])
r = q('c.toggle(); await sleep(2300); const tops=strut().map(a=>{ let x=a; while(x.get_parent() && x.get_parent()!==Main.layoutManager.uiGroup) x=x.get_parent(); return x; }); return {open:sc().isOpen, tops:tops.map(x=>x.get_transform().to_float().map(v=>Math.round(v*100)/100)), op:strut().map(a=>a.opacity), wa:wa(), rects:rects(), pinned:Object.hasOwn(Main.layoutManager,"_updateRegions")}')
print('closed:', r)
check('after closing the panel is flat, shown, the struts code is GNOME\'s own again, work area and windows unchanged',
      r and not r['open'] and r['tops'] == before['tops'] and all(o > 0 for o in r['op']) and not r['pinned'] and r['wa'] == before['wa'] and r['rects'] == before['rects'])
n = crit() - c0; check(f'no criticals ({n})', n == 0)
print(f'{sum(res)}/{len(res)} passed')
