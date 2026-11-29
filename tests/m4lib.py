import json, os, subprocess, sys, time
import numpy as np
from m0 import ev, S
from test_rot import shot, centroid

CTRL, ALT, SHIFT, SUPER = 0xffe3, 0xffe9, 0xffe1, 0xffeb
RIGHT, LEFT = 0xff53, 0xff51
def combo(keys, wait=900):
    ks = ','.join(hex(k) for k in keys)
    ev(f'''const ks=[{ks}]; for(const k of ks){{kbd.notify_keyval(us(),k,Clutter.KeyState.PRESSED); await sleep(30);}} await sleep(60); for(const k of [...ks].reverse()){{kbd.notify_keyval(us(),k,Clutter.KeyState.RELEASED); await sleep(30);}} await sleep({wait}); return 1''')
def sc(expr):  # evaluate an expression with s = scene
    return ev(f'const s=globalThis.__cube3d.scene; const wm=global.workspace_manager; {expr}', 40)
def spawn(title, color='0.9,0.9,0.7'):
    log = f'{S}/probe_{title}.log'; open(log, 'w').close()
    env = dict(os.environ, WAYLAND_DISPLAY='wayland-m0', GDK_BACKEND='wayland', GTK_A11Y='none')
    subprocess.Popen([sys.executable, 'probe.py', log, title, color], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(3)
    return log
def lines(title):
    p = f'{S}/probe_{title}.log'
    if not os.path.exists(p): p = f'{S}/probe_{title[3:]}.log'     # WinA -> probe_A.log
    return [l for l in open(p).read().splitlines() if not l.startswith('tick')]
WIN = 'global.get_window_actors().find(a=>a.meta_window.title.startsWith("%s"))'
def click_win(title, ox=0, oy=0, btn='PRIMARY'):
    r = ev(f'''const t={WIN % title}; const v=t.get_children()[0].get_abs_allocation_vertices(); const x=(v[0].x+v[3].x)/2+{ox}, y=(v[0].y+v[3].y)/2+{oy};
ptr.notify_absolute_motion(us(),x-25,y); await sleep(250); ptr.notify_absolute_motion(us(),x,y); await sleep(250);
ptr.notify_button(us(),Clutter.BUTTON_{btn},Clutter.ButtonState.PRESSED); await sleep(60); ptr.notify_button(us(),Clutter.BUTTON_{btn},Clutter.ButtonState.RELEASED); await sleep(500); return [x,y]''')
    return r['out']
def info():
    return sc('''return {open:s.isOpen, F:s.faces.length, face:s.currentFace, ws:wm.get_active_workspace_index(), n:wm.get_n_workspaces(),
 wins:global.get_window_actors().map(a=>[(a.meta_window.title ?? "popup").slice(0,6), a.meta_window.get_workspace()?.index() ?? "all", a.get_parent()?.name?.replace("cube3d-","")??"?", a.visible]),
 clones:s.faces.map(f=>f.layer.get_children().filter(c=>c.toString().includes("ClutterClone")).length)}''')['out']

