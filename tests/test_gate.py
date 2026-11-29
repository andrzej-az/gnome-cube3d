# Closed cube: Ctrl+Alt held, left press opens the cube, the held button carries on as a rotation drag.
from m0 import ev, S
def crit(): return sum(1 for l in open(S+'/shell.log') if 'CRITICAL' in l or 'JS ERROR' in l)
CTRL, ALT = 0xffe3, 0xffe9
ev('''const em=Main.extensionManager; const u="cube3d@andrzej-az.github.io"; const e0=globalThis.__cube3d; if(e0?.scene?.isOpen){e0.exit({animate:false}); await sleep(600);} em.disableExtension(u); await sleep(1200); em.enableExtension(u); await sleep(2500); Main.overview.hide(); await sleep(900); return 1''')
for i in range(2): ev('Main.overview.hide(); await sleep(700); return 1')
c0=crit()
def log_lines(name): return len(open(f'{S}/probe_{name}.log').read().splitlines())
def state(): return ev('const s=globalThis.__cube3d.scene; return [s.isOpen, s.isOpen?Math.round(s.yaw):null]')['out']
print('before', state())
pt=[702,569]
n0=log_lines('C')
r=ev(f'''kbd.notify_keyval(us(),{CTRL},Clutter.KeyState.PRESSED); kbd.notify_keyval(us(),{ALT},Clutter.KeyState.PRESSED); await sleep(300);
const gate=globalThis.__cube3d._gate.visible;
ptr.notify_absolute_motion(us(),{pt[0]},{pt[1]}); await sleep(250);
ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.PRESSED); await sleep(900);
const opened=globalThis.__cube3d.scene.isOpen;
for (let dx=0; dx>=-320; dx-=40) {{ ptr.notify_absolute_motion(us(),{pt[0]}+dx,{pt[1]}); await sleep(40); }}
const mid=Math.round(globalThis.__cube3d.scene.yaw);
ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.RELEASED); await sleep(1000);
kbd.notify_keyval(us(),{ALT},Clutter.KeyState.RELEASED); kbd.notify_keyval(us(),{CTRL},Clutter.KeyState.RELEASED); await sleep(300);
return {{gateShown:gate, opened, yawWhileDragging:mid}}''', 60)
print(r.get('out'), r.get('error','')[:200])
print('after', state())
log=open(f'{S}/probe_C.log').read().splitlines()[n0:]
print('app got press/release:', [l for l in log if l.startswith(('press','release'))])
ev('globalThis.__cube3d.exit({animate:false}); await sleep(600); return 1')
# without the keys nothing changes: a plain click on a window just reaches the app
print('errors', crit()-c0)
