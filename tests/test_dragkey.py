# Modifier + left drag rotates the cube, also over a window; without the modifier a click on a window reaches the app.
import time
from m0 import ev, S
def crit(): return sum(1 for l in open(S+'/shell.log') if 'CRITICAL' in l or 'JS ERROR' in l)
CTRL, ALT = 0xffe3, 0xffe9
for i in range(3): ev('Main.overview.hide(); await sleep(700); return 1')
c0=crit()
ev('''const e=globalThis.__cube3d, s=e.scene; if (s.isOpen) { e.exit({animate:false}); await sleep(700); } e.enter({animate:false, zoom:250, pitch:12}); await sleep(900); s.stopAnimation(); return 1''')
# a point on the topmost front-face window (use the window under the cube centre, projected)
pt=ev('''const s=globalThis.__cube3d.scene; const w=global.get_window_actors().filter(a=>a.meta_window.title.startsWith("WinC"))[0];
const q=w.get_abs_allocation_vertices(); return [Math.round((q[0].x+q[3].x)/2), Math.round((q[0].y+q[3].y)/2)]''')['out']
print('window centre on screen', pt)
def log_lines(name): return len(open(f'{S}/probe_{name}.log').read().splitlines())
def state(): return ev('const s=globalThis.__cube3d.scene; return [Math.round(s.yaw), Math.round(s.pitch), s.isOpen]')['out']
n0=log_lines('C')
print('before', state())
# 1. plain click on the window: delivered to the app, no rotation
ev(f'''ptr.notify_absolute_motion(us(),{pt[0]},{pt[1]}); await sleep(200); ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.PRESSED); await sleep(80); ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.RELEASED); await sleep(300); return 1''')
print('plain click on window: app events +%d, view %s' % (log_lines('C')-n0, state()))
# 2. Ctrl+Alt held, left drag over the same window
n1=log_lines('C')
r=ev(f'''kbd.notify_keyval(us(),{CTRL},Clutter.KeyState.PRESSED); kbd.notify_keyval(us(),{ALT},Clutter.KeyState.PRESSED); await sleep(250);
const shield=global.stage.get_children?.().length; 
ptr.notify_absolute_motion(us(),{pt[0]},{pt[1]}); await sleep(200);
ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.PRESSED); await sleep(100);
for (let dx=0; dx>=-320; dx-=40) {{ ptr.notify_absolute_motion(us(),{pt[0]}+dx,{pt[1]}); await sleep(40); }}
const mid=[Math.round(globalThis.__cube3d.scene.yaw)];
ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.RELEASED); await sleep(900);
kbd.notify_keyval(us(),{ALT},Clutter.KeyState.RELEASED); kbd.notify_keyval(us(),{CTRL},Clutter.KeyState.RELEASED); await sleep(300);
return mid''')
print('Ctrl+Alt + drag 320px left: yaw while held', r['out'], ', after', state(), ', app events +%d' % (log_lines('C')-n1))
print('shield hidden after release:', ev('const i=globalThis.__cube3d._input; return i._shield.visible')['out'])
ev('globalThis.__cube3d.exit({animate:false}); await sleep(600); return 1')
print('errors', crit()-c0)
