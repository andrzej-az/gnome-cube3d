import json, time
from m0 import ev, S
from test_rot import shot, centroid
rect = 'const a=global.get_window_actors().find(a=>a.meta_window.title==="M0Probe"); const r=a.meta_window.get_frame_rect();'
# put window back on active workspace, rotate 30 deg
print(ev(rect+'a.meta_window.change_workspace_by_index(0,false); await sleep(300); global.window_group.rotation_angle_y=30; await sleep(300); a.show(); return [r.x,r.y,a.visible]')['out'])

# R4: Alt+drag move under rotation
img = shot('pre_move'); c = centroid(img,(255,0,0)); x0,y0 = round(c[0]), round(c[1])
r = ev(rect+f'''const before=[r.x,r.y];
kbd.notify_keyval(us(),0xffe9,Clutter.KeyState.PRESSED); await sleep(100);
ptr.notify_absolute_motion(us(),{x0},{y0}); await sleep(200);
ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.PRESSED); await sleep(150);
for(let i=1;i<=10;i++){{ptr.notify_absolute_motion(us(),{x0}+i*10,{y0}); await sleep(40);}}
await sleep(150); ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.RELEASED); await sleep(100);
kbd.notify_keyval(us(),0xffe9,Clutter.KeyState.RELEASED); await sleep(300);
const r2=a.meta_window.get_frame_rect(); return {{before, after:[r2.x,r2.y], pointer_dx:100}}''')
print('R4 Alt-drag move (+100px screen dx):', r['out'])
img = shot('post_move'); c2 = centroid(img,(255,0,0))
print('   red target screen pos before/after:', (x0,y0), (round(c2[0]),round(c2[1])), '=> visual shift', round(c2[0])-x0)

# R3: minimize / unminimize while rotated; group transform intact?
r = ev(rect+'''const g=global.window_group; const pre=g.rotation_angle_y;
a.meta_window.minimize(); await sleep(900); const midvis=a.visible; 
a.meta_window.unminimize(); await sleep(900);
return {pre, post:g.rotation_angle_y, actor_rot:[a.rotation_angle_y,a.scale_x,a.opacity], vis_after:a.visible, minimized:a.meta_window.minimized}''')
print('R3 minimize/unminimize:', r['out'])
img = shot('post_min'); print('   red visible/rotated after unminimize:', centroid(img,(255,0,0)))

# R3b: new window mapped while rotated; spawn second probe via GLib
r = ev('''GLib.spawn_command_line_async("true"); return global.get_window_actors().length''')
# close window while rotated: kill via delete
r = ev(rect+'''const g=global.window_group; a.meta_window.delete(global.get_current_time()); await sleep(1200);
return {n:global.get_window_actors().length, rot:g.rotation_angle_y}''')
print('R3 close window while rotated:', r['out'])
