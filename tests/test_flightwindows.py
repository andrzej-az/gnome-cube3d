# During a workspace-switch flight the windows of the old workspace stay on their face in every frame
# (GNOME 51 hides them a frame after the switch, which now happens under the cube).
# Run in a one- or two-monitor shell:  python3 test_flightwindows.py
from m0 import ev, S
def crit(): return sum(1 for l in open(S+'/shell.log') if 'CRITICAL' in l or 'JS ERROR' in l)
for i in range(3): ev('Main.overview.hide(); await sleep(800); return 1')
c0 = crit()
H = 'const c=globalThis.__cube3d; const wm=global.workspace_manager; const mine=()=>global.get_window_actors().filter(a=>/^Win/.test(a.meta_window.title));'
def q(s, t=60):
    r = ev(H+s, t)
    if not r.get('ok'): print('ERROR', r.get('error', '')[:300])
    return r.get('out')
res = []
def check(name, ok): res.append(bool(ok)); print(('PASS ' if ok else 'FAIL ') + name)
mons = q('return Main.layoutManager.monitors.length')
FLIGHT = '''const frames=[]; const ap=global.stage.connect("after-paint",()=>{ if(c.scene.isOpen) frames.push(mine().filter(a=>a.get_parent()?.name?.startsWith("cube3d-layer")).map(a=>a.visible?1:0).join("")); });
const ks=[0xffe3,0xffe9,0xff53]; for(const k of ks){kbd.notify_keyval(us(),k,Clutter.KeyState.PRESSED); await sleep(30);} await sleep(40); for(const k of [...ks].reverse()){kbd.notify_keyval(us(),k,Clutter.KeyState.RELEASED); await sleep(30);}
for(let i=0;i<100 && !c.scene.isOpen;i++) await sleep(10); for(let i=0;i<300 && c.scene.isOpen;i++) await sleep(20); global.stage.disconnect(ap);
const hidden=frames.filter(f=>f.includes("0")).length;
const after=mine().map(a=>[a.meta_window.title.slice(0,4), a.visible, a.get_parent()?.constructor?.name]);
return {frames:frames.length, framesWithHiddenWindow:hidden, sample:frames.slice(0,4), after}'''
modes = ['plain'] + (['separate'] if mons >= 2 else [])
for mode in modes:
    if mode == 'separate':
        q('new Gio.Settings({schema_id:"org.gnome.mutter"}).set_boolean("workspaces-only-on-primary", false); await sleep(400); c._settings.set_boolean("separate-workspaces", true); await sleep(4000); return 1')
    else:
        q('const m=new Gio.Settings({schema_id:"org.gnome.mutter"}); m.set_boolean("dynamic-workspaces", false); new Gio.Settings({schema_id:"org.gnome.desktop.wm.preferences"}).set_int("num-workspaces",4); await sleep(1200); wm.get_workspace_by_index(0).activate(global.get_current_time()); await sleep(800); return 1')
    q('ptr.notify_absolute_motion(us(),600,400); await sleep(300); return 1')
    r = q(FLIGHT); print(f'{mode}:', r)
    check(f'{mode}: windows on the cube stay shown in every frame of the flight', r and r['frames'] > 5 and r['framesWithHiddenWindow'] == 0)
    if mode == 'plain':
        check(f'{mode}: after the flight the old workspace\'s windows are hidden by GNOME again', r and all(not v for t, v, p in r['after']))
    else:
        check(f'{mode}: after the flight every window is back in GNOME\'s window group', r and all(p == 'Meta_WindowGroup' for t, v, p in r['after']))
    # minimizing still hides a window on the cube
    r = q('const w=mine()[0].meta_window; w.get_workspace().activate(global.get_current_time()); await sleep(900); c.toggle(); await sleep(1500); w.minimize(); await sleep(800); const a=mine()[0]; const v=a.visible; c.exit({animate:false}); await sleep(800); w.unminimize(); await sleep(600); return {visibleWhileMinimized:v}')
    check(f'{mode}: a window minimized on the front face while the cube is open stays hidden', r and r['visibleWhileMinimized'] is False)
n = crit() - c0; check(f'no criticals ({n})', n == 0)
print(f'{sum(res)}/{len(res)} passed')
