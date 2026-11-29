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
def lines(title): return [l for l in open(f'{S}/probe_{title}.log').read().splitlines() if not l.startswith('tick')]
WIN = 'global.get_window_actors().find(a=>a.meta_window.title.startsWith("%s"))'
def click_win(title, ox=0, oy=0, btn='PRIMARY'):
    r = ev(f'''const t={WIN % title}; const v=t.get_children()[0].get_abs_allocation_vertices(); const x=(v[0].x+v[3].x)/2+{ox}, y=(v[0].y+v[3].y)/2+{oy};
ptr.notify_absolute_motion(us(),x-25,y); await sleep(250); ptr.notify_absolute_motion(us(),x,y); await sleep(250);
ptr.notify_button(us(),Clutter.BUTTON_{btn},Clutter.ButtonState.PRESSED); await sleep(60); ptr.notify_button(us(),Clutter.BUTTON_{btn},Clutter.ButtonState.RELEASED); await sleep(500); return [x,y]''')
    return r['out']
def info():
    return sc('''return {open:s.isOpen, F:s.faces.length, face:s.currentFace, ws:wm.get_active_workspace_index(), n:wm.get_n_workspaces(),
 wins:global.get_window_actors().map(a=>[a.meta_window.title.slice(0,6), a.meta_window.get_workspace()?.index() ?? "all", a.get_parent()?.name?.replace("cube3d-","")??"?", a.visible]),
 clones:s.faces.map(f=>f.actor.get_children().filter(c=>c.toString().includes("ClutterClone")).length)}''')['out']

# ---- setup: 4 static workspaces; A on ws0, B ws1, C ws2
print(ev('''new Gio.Settings({schema_id:"org.gnome.mutter"}).set_boolean("dynamic-workspaces", false); await sleep(300);
const wm=global.workspace_manager; while(wm.get_n_workspaces()<4) wm.append_new_workspace(false, global.get_current_time()); await sleep(300);
const f=t=>global.get_window_actors().find(a=>a.meta_window.title.startsWith(t)).meta_window;
f("WinB").change_workspace_by_index(1,false); f("WinC").change_workspace_by_index(2,false); await sleep(400);
wm.get_workspace_by_index(0).activate(global.get_current_time()); Main.overview.hide(); await sleep(1500); return 1''').get('error',''))
for i in range(3): ev('Main.overview.hide(); await sleep(1000); return 1')
ev('globalThis.__cube3d.enter({animate:false}); const s=globalThis.__cube3d.scene; s.setView({pitch:12, zoomDepth:s.zoomMax*0.5}); await sleep(700); return 1')
print('open:', json.dumps(info()))

print('\n--- T1 new window opened while the cube is open')
spawn('WinD', '1.0,0.9,0.6')
i = info(); print('  ', json.dumps([w for w in i['wins'] if w[0]=='WinD']), '| face0 clones', i['clones'])
nD = len(lines('WinD'))
print('   click on it delivers:', [l for l in (click_win('WinD') and lines('WinD')[nD:]) if l.startswith('press')])

print('--- T2 close a window while open')
before = len(info()['wins'])
sc('const t=%s; t.meta_window.delete(global.get_current_time()); await sleep(1200); return 1' % (WIN % 'WinD'))
print('   windows', before, '->', len(info()['wins']), '| scene entries', sc('return s._moved.length')['out'], '| errors:', sc('return 1').get('error',''))

print('--- T3 move a window to another workspace while open')
sc('const t=%s; t.meta_window.change_workspace_by_index(3,false); await sleep(600); return 1' % (WIN % 'WinA'))
print('   WinA ->', [w for w in info()['wins'] if w[0]=='WinA'])
sc('const t=%s; t.meta_window.change_workspace_by_index(0,false); await sleep(600); return 1' % (WIN % 'WinA'))
print('   WinA back ->', [w for w in info()['wins'] if w[0]=='WinA'])

print('--- T4 sticky window: real on active face, clone on every other face; follows the active workspace')
sc('const t=%s; t.meta_window.stick(); await sleep(700); return 1' % (WIN % 'WinA'))
i = info(); print('   WinA', [w for w in i['wins'] if w[0]=='WinA'], '| clones per face', i['clones'])
sc('wm.get_workspace_by_index(2).activate(global.get_current_time()); await sleep(1200); return 1')
i = info(); print('   after switch to ws2: WinA', [w for w in i['wins'] if w[0]=='WinA'], '| clones per face', i['clones'])
sc('const t=%s; t.meta_window.unstick(); await sleep(700); wm.get_workspace_by_index(0).activate(global.get_current_time()); await sleep(1200); return 1' % (WIN % 'WinA'))
i = info(); print('   unstuck: WinA', [w for w in i['wins'] if w[0]=='WinA'], 'ws', i['ws'], '| clones per face', i['clones'])

print('--- T9 minimize / unminimize a front-face window while open')
sc('wm.get_workspace_by_index(0).activate(global.get_current_time()); await sleep(900); return 1')
sc('const t=%s; t.meta_window.change_workspace_by_index(0,false); await sleep(500); return 1' % (WIN % 'WinA'))
sc('const t=%s; t.meta_window.minimize(); await sleep(800); return 1' % (WIN % 'WinA'))
i = info(); print('   minimized: WinA', [w for w in i['wins'] if w[0]=='WinA'], 'clones', i['clones'])
sc('const t=%s; t.meta_window.unminimize(); await sleep(800); return 1' % (WIN % 'WinA'))
i = info(); print('   restored:  WinA', [w for w in i['wins'] if w[0]=='WinA'], 'clones', i['clones'])
