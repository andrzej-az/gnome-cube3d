import json, time
from m0 import ev, S
from test_rot import shot, centroid, click_at
LOG = S + '/probe.log'
def lines(n0): return [l for l in open(LOG).read().splitlines()[n0:] if not l.startswith('tick')]
def n(): return len(open(LOG).read().splitlines())

# E: keyboard + endless yaw (30 + 3*360)
n0 = n()
ev('''const g=global.window_group; g.set_pivot_point(0.5,0.5); g.rotation_angle_y=30+360*3; await sleep(300);
ptr.notify_absolute_motion(us(),700,450); await sleep(200);
kbd.notify_keyval(us(),0x61,Clutter.KeyState.PRESSED); await sleep(50); kbd.notify_keyval(us(),0x61,Clutter.KeyState.RELEASED); await sleep(200); return 1''')
print('E key+yaw1110:', lines(n0))
img = shot('yaw1110'); print('red centroid at yaw 1110:', centroid(img, (255,0,0)), '(yaw 30 gave 656,461)')

# C: popup on rotated window (yaw 30): right-click inside window, then click popup button
ev('global.window_group.rotation_angle_y=30; await sleep(300); return 1')
n0 = n()
img = shot('pre_popup'); c = centroid(img, (255,0,0))
# right click slightly left of red target
rx, ry = round(c[0]) - 120, round(c[1]) - 30
ev(f'''ptr.notify_absolute_motion(us(),{rx},{ry}); await sleep(250);
ptr.notify_button(us(),Clutter.BUTTON_SECONDARY,Clutter.ButtonState.PRESSED); await sleep(80);
ptr.notify_button(us(),Clutter.BUTTON_SECONDARY,Clutter.ButtonState.RELEASED); await sleep(800); return 1''')
print('C popup open:', lines(n0))
r = ev('return global.get_window_actors().map(a=>({t:a.meta_window.title,type:a.meta_window.window_type,rect:[a.meta_window.get_frame_rect().x,a.meta_window.get_frame_rect().y,a.meta_window.get_frame_rect().width,a.meta_window.get_frame_rect().height],parent:a.get_parent().toString()}))')
print(json.dumps(r['out']))
img = shot('popup_rot')
# find popup button: look for the lightest/darkest distinct region -> just screenshot saved; click its center via actor vertices
r = ev('''const w=global.get_window_actors().find(a=>a.meta_window.get_frame_rect().width<400);
if(!w) return null; const v=w.get_children()[0].get_abs_allocation_vertices?.(); 
return v?v.map(p=>[p.x,p.y]):"nov"''')
print('popup actor projected vertices:', r['out'])
