import json, time
from m0 import ev, S
from test_rot import shot, centroid
LOG = S + '/probe.log'
def ticks_rate(sec=2.0):
    def last():
        t=[l for l in open(LOG).read().splitlines() if l.startswith('tick')]
        return int(t[-1].split()[1]) if t else 0
    a=last(); time.sleep(sec); b=last(); return (b-a)/sec
def n(): return len(open(LOG).read().splitlines())

# popup click (popup from previous test still open at yaw 30)
n0=n()
r=ev('''const w=global.get_window_actors().find(a=>a.meta_window.get_frame_rect().width<400); if(!w) return null;
const v=w.get_children()[0].get_abs_allocation_vertices(); const x=(v[0].x+v[3].x)/2, y=(v[0].y+v[3].y)/2;
ptr.notify_absolute_motion(us(),x,y); await sleep(250);
ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.PRESSED); await sleep(80);
ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.RELEASED); await sleep(300); return [x,y]''')
print('C popup click at', r['out'], '->', [l for l in open(LOG).read().splitlines()[n0:] if not l.startswith('tick')])

ev('global.window_group.rotation_angle_y=0; await sleep(300); return 1')
print('frame ticks/s visible:', ticks_rate())

# R2: move window to another workspace; switch away
r = ev('''const wm=global.workspace_manager; wm.append_new_workspace(false, global.get_current_time()); await sleep(200);
const a=global.get_window_actors().find(a=>a.meta_window.title==="M0Probe");
a.meta_window.change_workspace_by_index(1,false); await sleep(300);
return {n:wm.get_n_workspaces(), active:wm.get_active_workspace_index(), vis:a.visible, winws:a.meta_window.get_workspace().index()}''')
print('after move to ws1 (still viewing ws0):', r['out'])
print('frame ticks/s while on hidden ws:', ticks_rate())

# can the extension force the actor visible?
r = ev('''const a=global.get_window_actors().find(a=>a.meta_window.title==="M0Probe"); a.show(); await sleep(500);
return {vis:a.visible, mapped:a.mapped, minimized:a.meta_window.minimized, showing:a.meta_window.showing_on_its_workspace()}''')
print('after actor.show():', r['out'])
print('frame ticks/s after forcing show:', ticks_rate())
img = shot('ws_forced'); print('red visible while on other ws (forced show):', centroid(img,(255,0,0)))
# input to forced window?
n0=n()
ev('''ptr.notify_absolute_motion(us(),700,450); await sleep(200); ptr.notify_absolute_motion(us(),770,496); await sleep(250);
ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.PRESSED); await sleep(80);
ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.RELEASED); await sleep(300); return 1''')
print('input on forced-visible other-ws window:', [l for l in open(LOG).read().splitlines()[n0:] if not l.startswith('tick')])
# does it survive a few seconds / re-sync?
time.sleep(2)
print('still visible after 2s:', ev('const a=global.get_window_actors().find(a=>a.meta_window.title==="M0Probe"); return a.visible')['out'])
