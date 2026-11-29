# dash-to-panel's window previews open next to its panel on the cube's face (not at the bottom of the
# screen) while the cube is open and still, and at their usual place when the cube is closed.
# Run with EXTRA=dash-to-panel@jderose9.github.com:  python3 test_dtppreviews.py
from m0 import ev, S
from test_rot import shot
def crit(): return sum(1 for l in open(S+'/shell.log') if 'CRITICAL' in l or 'JS ERROR' in l)
for i in range(3): ev('Main.overview.hide(); await sleep(800); return 1')
c0 = crit()
H = '''const c=globalThis.__cube3d; const sc=()=>c.scene;
const strut=()=>(Main.layoutManager._trackedActors??[]).filter(d=>d.affectsStruts).map(d=>d.actor);
const ext=a=>{ const e=a.get_transformed_extents(); return [Math.round(e.origin.x), Math.round(e.origin.y), Math.round(e.origin.x+e.size.width), Math.round(e.origin.y+e.size.height)]; };
const icons=()=>{ const out=[]; const walk=x=>{ for(const ch of x.get_children()){ if(/AppIcon/.test(ch.constructor.name) && ch.is_mapped() && ch.app?.get_windows?.().some(w=>/^Win/.test(w.title))) out.push(ch); else walk(ch); } }; walk(strut()[0]); return out; };
const pop=()=>Main.layoutManager.uiGroup.get_children().find(x=>x.constructor.name==="PreviewMenu" && x.panel?.panelBox===strut()[0]);
const hover=async()=>{ const ic=icons()[0]; const e=ext(ic); ptr.notify_absolute_motion(us(),10,10); await sleep(300); ptr.notify_absolute_motion(us(),Math.round((e[0]+e[2])/2),Math.round((e[1]+e[3])/2)); await sleep(1200); const p=pop(); return {icon:e, opened:!!p?.opened, menu:p ? ext(p.menu) : null, panel:ext(strut()[0])}; };
'''
def q(s, t=60):
    r = ev(H+s, t)
    if not r.get('ok'): print('ERROR', r.get('error', '')[:400])
    return r.get('out')
res = []
def check(name, ok): res.append(bool(ok)); print(('PASS ' if ok else 'FAIL ') + name)
print('set up:', q('const d=new Gio.Settings({schema_id:"org.gnome.shell.extensions.dash-to-panel"}); d.set_boolean("show-window-previews",true); d.set_boolean("group-apps",false); await sleep(1500); return {icons:icons().length, pop:!!pop()}'))
flat = q('const r=await hover(); ptr.notify_absolute_motion(us(),640,300); await sleep(900); return r')
print('closed cube:', flat)
check('closed cube: the previews open right above the panel', flat and flat['opened'] and abs(flat['menu'][3] - flat['panel'][1]) < 30)
r = q('c.toggle(); await sleep(2300); const h=await hover(); const cube=ext(sc()._views[0].faces[sc()._frontOf(sc()._views[0])].actor); return {...h, live:sc()._chromeLive}')
print('open cube:', r)
check('open cube: the previews open', r and r['opened'])
check('open cube: they sit right above the panel on the face (bottom edge within 30 px of its top edge)', r and r['menu'] and abs(r['menu'][3] - r['panel'][1]) < 30)
check('open cube: well above the bottom of the screen', r and r['menu'] and r['menu'][3] < 760)
shot('dtp_preview_on_face')
r = q('ptr.notify_absolute_motion(us(),640,200); await sleep(900); sc().rotateBy(1); await sleep(1500); c.toggle(); await sleep(2300); const p=pop(); return {tx:p.translation_x, ty:p.translation_y}')
print('closed again:', r)
check('closed again: the previews are back in their own place (no shift left)', r and r['tx'] == 0 and r['ty'] == 0)
n = crit() - c0; check(f'no criticals ({n})', n == 0)
print(f'{sum(res)}/{len(res)} passed')
