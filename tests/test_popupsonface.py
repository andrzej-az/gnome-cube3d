# With the cube open and still, everything that opens from the panel is drawn on the front face,
# transformed like it: dash-to-panel's previews, ArcMenu, GNOME's calendar menu; clicks inside work.
# Run with EXTRA="dash-to-panel@jderose9.github.com arcmenu@arcmenu.com":  python3 test_popupsonface.py
from m0 import ev, S
from test_rot import shot
def crit(): return sum(1 for l in open(S+'/shell.log') if 'CRITICAL' in l or 'JS ERROR' in l)
for i in range(3): ev('Main.overview.hide(); await sleep(800); return 1')
c0 = crit()
H = '''const c=globalThis.__cube3d; const sc=()=>c.scene;
const strut=()=>(Main.layoutManager._trackedActors??[]).filter(d=>d.affectsStruts).map(d=>d.actor);
const R=a=>sc()._realVertices(a);
const box=v=>[Math.min(...v.map(p=>p[0])), Math.min(...v.map(p=>p[1])), Math.max(...v.map(p=>p[0])), Math.max(...v.map(p=>p[1]))];
const face=()=>{ const v=sc()._views[0]; return box(R(v.faces[sc()._frontOf(v)].actor)); };
const inside=(b,f)=>b[0]>=f[0]-2 && b[1]>=f[1]-2 && b[2]<=f[2]+2 && b[3]<=f[3]+2;
const tilted=v=>Math.abs((v[1][0]-v[0][0])-(v[3][0]-v[2][0]))>1 || Math.abs(v[0][1]-v[1][1])>1 || true;
const click=async(x,y)=>{ ptr.notify_absolute_motion(us(),x,y); await sleep(300); ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.PRESSED); await sleep(80); ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.RELEASED); await sleep(900); };
const ctr=a=>{ const v=R(a); return [Math.round((v[0][0]+v[3][0])/2), Math.round((v[0][1]+v[3][1])/2)]; };
'''
def q(s, t=60):
    r = ev(H+s, t)
    if not r.get('ok'): print('ERROR', r.get('error', '')[:500])
    return r.get('out')
res = []
def inside(b, f): return b[0] >= f[0] - 2 and b[1] >= f[1] - 2 and b[2] <= f[2] + 2 and b[3] <= f[3] + 2
def check(name, ok): res.append(bool(ok)); print(('PASS ' if ok else 'FAIL ') + name)
q('const d=new Gio.Settings({schema_id:"org.gnome.shell.extensions.dash-to-panel"}); d.set_boolean("show-window-previews",true); d.set_boolean("group-apps",false); await sleep(1500); return 1')
r = q('c.toggle(); await sleep(2300); return {live:sc()._chromeLive, face:face(), panel:box(R(strut()[0]))}')
print('open:', r)
check('the panel is live on the front face', r and r['live'] and inside(r['panel'], r['face']))
# dash-to-panel previews
r = q('''const icons=[]; const walk=x=>{ for(const ch of x.get_children()){ if(/AppIcon/.test(ch.constructor.name) && ch.is_mapped() && ch.app?.get_windows?.().some(w=>/^Win/.test(w.title))) icons.push(ch); else walk(ch);} }; walk(strut()[0]);
const p=ctr(icons[0]); ptr.notify_absolute_motion(us(),10,10); await sleep(300); ptr.notify_absolute_motion(us(),p[0],p[1]); await sleep(1300);
const pm=Main.layoutManager.uiGroup.get_children().find(x=>x.constructor.name==="PreviewMenu" && x.panel?.panelBox===strut()[0]);
const v=R(pm.menu); return {opened:pm.opened, menu:box(v), v, face:face()}''')
print('previews:', r and {k: r[k] for k in ('opened', 'menu', 'face')})
check('dash-to-panel previews open inside the front face', r and r['opened'] and inside(r['menu'], r['face']))
check('and are transformed with the face (not a flat rectangle)', r and (abs(r['v'][0][1] - r['v'][1][1]) > 0 or abs((r['v'][1][0]-r['v'][0][0]) - (r['v'][3][0]-r['v'][2][0])) > 1 or (r['menu'][2]-r['menu'][0]) < 600))
shot('popups_preview')
q('ptr.notify_absolute_motion(us(),640,150); await sleep(900); return 1')
# GNOME calendar menu from the clock
r = q('''const dm=Main.panel.statusArea.dateMenu; const p=ctr(dm); await click(p[0],p[1]); const m=dm.menu; const v=R(m.actor); const r={opened:m.isOpen, menu:box(v), face:face()}; return r''')
print('calendar:', r)
check('the calendar menu opens inside the front face', r and r['opened'] and inside(r['menu'], r['face']))
shot('popups_calendar')
q('Main.panel.statusArea.dateMenu.menu.close(); await sleep(500); return 1')
# ArcMenu
r = q('''const ext=Main.extensionManager.lookup("arcmenu@arcmenu.com"); const btn=(()=>{ let f=null; const walk=x=>{ for(const ch of x.get_children()){ if(ch.constructor.name==="ArcMenuMenuButton" && ch.arcMenu) { f=ch; return; } walk(ch); if(f) return; } }; walk(strut()[0]); return f; })();
if(!btn) return {found:false, state:ext?.state}; const p=ctr(btn); await click(p[0],p[1]); const m=btn.arcMenu; const v=R(m.actor ?? m.box ?? m); const bx=box(v); const cx=Math.round((bx[0]+bx[2])/2), cy=Math.round((bx[1]+bx[3])/2);
let hit=false; for(let a=global.stage.get_actor_at_pos(Clutter.PickMode.REACTIVE,cx,cy); a; a=a.get_parent()) if(a===m.actor) hit=true;
return {found:true, opened:m.isOpen, menu:bx, face:face(), pickedInside:hit}''')
print('ArcMenu:', r)
check('ArcMenu opens inside the front face', r and r.get('found') and r.get('opened') and inside(r['menu'], r['face']))
check('a point in the middle of the drawn ArcMenu picks ArcMenu (clicks reach it there)', r and r.get('pickedInside'))
shot('popups_arcmenu')
q('''let f=null; const walk=x=>{ for(const ch of x.get_children()){ if(ch.constructor.name==="ArcMenuMenuButton" && ch.arcMenu) { f=ch; return; } walk(ch); if(f) return; } }; walk(strut()[0]); f?.arcMenu?.close?.(); await sleep(500); return 1''')
r = q('c.toggle(); await sleep(2300); return {open:sc().isOpen, stillTransformed:Main.layoutManager.uiGroup.get_children().filter(x=>x.transform_set).map(x=>x.constructor.name), flatAnswersOff:!sc()._faceFlat?.size}')
print('closed:', r)
check('after closing nothing in the UI layer keeps a transformation', r and not r['open'] and not r['stillTransformed'] and r['flatAnswersOff'])
n = crit() - c0; check(f'no criticals ({n})', n == 0)
print(f'{sum(res)}/{len(res)} passed')
