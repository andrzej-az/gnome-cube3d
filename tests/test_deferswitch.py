# Workspace shortcut with the flight: the cube must be on screen before the workspace switches, so that
# panels which follow the workspace (dash-to-panel's window list) change under the cube, not before it.
# Run in a two-monitor shell: python3 test_deferswitch.py
from m0 import ev, S
def crit(): return sum(1 for l in open(S+'/shell.log') if 'CRITICAL' in l or 'JS ERROR' in l)
for i in range(3): ev('Main.overview.hide(); await sleep(800); return 1')
c0 = crit()
H = 'const c=globalThis.__cube3d; const wm=global.workspace_manager;'
def q(s, t=60):
    r = ev(H+s, t); return r.get('out', r)
PRESS = '''const press=async()=>{ const ks=[0xffe3,0xffe9,0xff53]; for(const k of ks){kbd.notify_keyval(us(),k,Clutter.KeyState.PRESSED); await sleep(30);} await sleep(40); for(const k of [...ks].reverse()){kbd.notify_keyval(us(),k,Clutter.KeyState.RELEASED); await sleep(30);} };
const measure=async()=>{ const t0=GLib.get_monotonic_time(); let cubeAt=null, switchAt=null, firstPaintWithCube=null;
  const sid=global.window_manager.connect("switch-workspace",()=>{ if(switchAt===null) switchAt=(GLib.get_monotonic_time()-t0)/1000; });
  const pid=global.stage.connect("after-paint",()=>{ if(firstPaintWithCube===null && c.scene.isOpen) firstPaintWithCube=(GLib.get_monotonic_time()-t0)/1000; });
  await press(); await sleep(1600); global.window_manager.disconnect(sid); global.stage.disconnect(pid);
  return {cubePainted:firstPaintWithCube && Math.round(firstPaintWithCube), switched:switchAt && Math.round(switchAt), open:c.scene.isOpen}; };'''
res = []
def check(name, ok): res.append(bool(ok)); print(('PASS ' if ok else 'FAIL ') + name)
for mode in ('separate', 'together'):
    if mode == 'separate':
        q('new Gio.Settings({schema_id:"org.gnome.mutter"}).set_boolean("workspaces-only-on-primary", false); await sleep(400); c._settings.set_boolean("separate-workspaces", true); await sleep(4000); return 1')
    else:
        q('c._settings.set_boolean("separate-workspaces", false); await sleep(1500); const m=new Gio.Settings({schema_id:"org.gnome.mutter"}); m.set_boolean("dynamic-workspaces", false); new Gio.Settings({schema_id:"org.gnome.desktop.wm.preferences"}).set_int("num-workspaces",4); await sleep(1500); return 1')
    for mon, x in ((1, 600), (2, 1900)):
        before = q(f'ptr.notify_absolute_motion(us(),{x},400); await sleep(400); return {{cur:c.sets?.active ? c.sets._current : null, act:wm.get_active_workspace_index()}}')
        r = q(PRESS + 'const m=await measure(); return {...m, cur:c.sets?.active ? c.sets._current : null, act:wm.get_active_workspace_index()};')
        print(f'{mode}, pointer on monitor {mon}: before {before} after {r}')
        check(f'{mode}, monitor {mon}: cube on screen before the switch', r['cubePainted'] is not None and r['switched'] is not None and r['cubePainted'] <= r['switched'])
        moved = (r['cur'] != before['cur']) if mode == 'separate' else (r['act'] != before['act'])
        check(f'{mode}, monitor {mon}: workspace switched, cube closed', moved and not r['open'])
    # three quick presses: ends three workspaces on, one flight
    before = q('ptr.notify_absolute_motion(us(),600,400); await sleep(400); return {cur:c.sets?.active ? c.sets._current : null, act:wm.get_active_workspace_index()}')
    r = q(PRESS + 'await press(); await sleep(120); await press(); await sleep(120); await press(); await sleep(2500); return {cur:c.sets?.active ? c.sets._current : null, act:wm.get_active_workspace_index(), open:c.scene.isOpen}')
    if mode == 'separate':
        own = [0, 2, 4, 6]; want = own[(own.index(before['cur'][0]) + 3) % 4]
        ok = r['cur'][0] == want and r['cur'][1] == before['cur'][1]
    else:
        ok = r['act'] == (before['act'] + 3) % 4
    print(f'{mode}, three quick presses: before {before} after {r}')
    check(f'{mode}, three quick presses end three workspaces on', ok and not r['open'])
n = crit() - c0
check(f'no criticals ({n})', n == 0)
print(f'{sum(res)}/{len(res)} passed')
