# With the cube open and still (after Super+C's animation, between turns), the real panels are on screen
# and clickable; while the cube turns or zooms their copies on the faces take over.
# Run with EXTRA=dash-to-panel@jderose9.github.com (or without, for GNOME's top bar):  python3 test_livepanel.py
from m0 import ev, S
from test_rot import shot
def crit(): return sum(1 for l in open(S+'/shell.log') if 'CRITICAL' in l or 'JS ERROR' in l)
for i in range(3): ev('Main.overview.hide(); await sleep(800); return 1')
c0 = crit()
H = '''const c=globalThis.__cube3d; const sc=()=>c.scene;
const strut=()=>(Main.layoutManager._trackedActors??[]).filter(d=>d.affectsStruts).map(d=>d.actor);
const clock=()=>Main.panel.statusArea.dateMenu;
const cpos=()=>{ const a=clock(); const [x,y]=a.get_transformed_position(); const [w,h]=a.get_transformed_size(); return [Math.round(x+w/2), Math.round(y+h/2)]; };
const pickIsPanel=()=>{ const [x,y]=cpos(); for(let a=global.stage.get_actor_at_pos(Clutter.PickMode.REACTIVE,x,y); a; a=a.get_parent()) { if(strut().includes(a)) return true; if((a.name||"").startsWith("cube3d")) return false; } return false; };
const st=()=>{ const s=sc(); const v=s._views?.[0]; const front=v ? s._frontOf(v) : -1;
  return {open:s.isOpen, live:s._chromeLive, realShown:strut().every(a=>a.opacity>0), pickIsPanel:pickIsPanel(),
    frontCopyHidden: v ? v.faces[front].chromeClones.every(x=>!x.visible) : null, sideCopiesShown: v ? v.faces.filter((f,i)=>i!==front).every(f=>f.chromeClones.every(x=>x.visible)) : null}; };
'''
def q(s, t=60):
    r = ev(H+s, t)
    if not r.get('ok'): print('ERROR', r.get('error', '')[:300])
    return r.get('out')
res = []
def check(name, ok): res.append(bool(ok)); print(('PASS ' if ok else 'FAIL ') + name)
r = q('c.toggle(); await sleep(250); const during=st(); await sleep(2000); return {during, after:st(), zoom:Math.round(sc().zoom)}')
print('Super+C:', r)
check('during the opening animation the copies are used', r and not r['during']['live'] and not r['during']['pickIsPanel'])
a = r and r['after']
check('after the opening animation the real panel is on screen and picked', a and a['live'] and a['realShown'] and a['pickIsPanel'])
check('the front face hides its copy, the side faces keep theirs', a and a['frontCopyHidden'] and a['sideCopiesShown'])
r = q('''const [x,y]=cpos(); ptr.notify_absolute_motion(us(),x,y); await sleep(300); ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.PRESSED); await sleep(80); ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.RELEASED); await sleep(700);
const opened=clock().menu.isOpen; clock().menu.close(); await sleep(400); return {opened, stillOpen:sc().isOpen}''')
print('click on the clock:', r)
check('a click on the panel\'s clock opens the calendar menu, the cube stays open', r and r['opened'] and r['stillOpen'])
shot('livepanel_open')
r = q('sc().rotateBy(1); await sleep(120); const during=st(); await sleep(1200); return {during, after:st()}')
print('turn by one face:', r)
check('while turning the copies take over', r and not r['during']['live'] and not r['during']['realShown'])
check('resting on the next face the real panel is back', r and r['after']['live'] and r['after']['pickIsPanel'] and r['after']['frontCopyHidden'])
r = q('sc().zoomBy(-1); await sleep(60); const during=st(); await sleep(900); return {during, after:st()}')
print('zoom one step:', r)
check('while zooming the copies take over, then the real panel is back', r and not r['during']['live'] and r['after']['live'])
r = q('c.toggle(); await sleep(2200); return {open:sc().isOpen, realShown:strut().every(a=>a.opacity>0), pickIsPanel:pickIsPanel()}')
print('closed:', r)
check('after closing the panel is normal', r and not r['open'] and r['realShown'] and r['pickIsPanel'])
n = crit() - c0; check(f'no criticals ({n})', n == 0)
print(f'{sum(res)}/{len(res)} passed')
