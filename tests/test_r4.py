from m0 import ev
from test_rot import shot, centroid
rect = 'const a=global.get_window_actors().find(a=>a.meta_window.title==="M0Probe"); const r=a.meta_window.get_frame_rect();'
def drag(yaw, btn, label, dx=100, dy=0):
    ev(f'global.window_group.rotation_angle_y={yaw}; await sleep(300); return 1')
    img = shot('pm'); c = centroid(img,(255,0,0)); x0,y0 = round(c[0]), round(c[1])
    B = 'Clutter.BUTTON_PRIMARY' if btn==1 else 'Clutter.BUTTON_SECONDARY'
    r = ev(rect+f'''const before=[r.x,r.y,r.width,r.height];
kbd.notify_keyval(us(),0xffeb,Clutter.KeyState.PRESSED); await sleep(100);
ptr.notify_absolute_motion(us(),{x0},{y0}); await sleep(200);
ptr.notify_button(us(),{B},Clutter.ButtonState.PRESSED); await sleep(150);
for(let i=1;i<=10;i++){{ptr.notify_absolute_motion(us(),{x0}+i*{dx/10},{y0}+i*{dy/10}); await sleep(40);}}
await sleep(150); ptr.notify_button(us(),{B},Clutter.ButtonState.RELEASED); await sleep(100);
kbd.notify_keyval(us(),0xffeb,Clutter.KeyState.RELEASED); await sleep(300);
const r2=a.meta_window.get_frame_rect(); return {{before, after:[r2.x,r2.y,r2.width,r2.height]}}''')
    print(label, 'yaw', yaw, 'screen dx', dx, '->', r['out'])
drag(0, 1, 'MOVE  ')
drag(30, 1, 'MOVE  ')
drag(60, 1, 'MOVE  ')
ev('global.window_group.rotation_angle_y=0; await sleep(200); return 1')
drag(0, 3, 'RESIZE', dx=-60, dy=-40)
drag(30, 3, 'RESIZE', dx=-60, dy=-40)
