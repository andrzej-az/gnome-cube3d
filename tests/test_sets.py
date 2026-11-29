import json
from m0 import ev, S
from m4lib import combo
from test_rot import shot
CTRL, ALT, RIGHT = 0xffe3, 0xffe9, 0xff53
def crit(): return sum(1 for l in open(S+'/shell.log') if 'CRITICAL' in l or 'JS ERROR' in l)
def lines(n): return open(f'{S}/probe_{n}.log').read().splitlines()
for i in range(3): ev('Main.overview.hide(); await sleep(800); return 1')
c0=crit()
H='''const a=t=>global.get_window_actors().find(x=>x.meta_window.title.startsWith(t)); const w=t=>a(t).meta_window; const wm=global.workspace_manager; const sets=globalThis.__cube3d.sets;
const vis=()=>Object.fromEntries(["WinA","WinB","WinC"].map(t=>[t, a(t).visible])); const st=()=>({active:wm.get_active_workspace_index(), n:wm.get_n_workspaces(), current:sets._current, focus:sets._focusK, vis:vis(), win:Object.fromEntries(["WinA","WinB","WinC"].map(t=>[t,[w(t).get_monitor(), w(t).get_workspace()?.index(), w(t).is_on_all_workspaces(), sets._rec.get(w(t))?.ws]]))});
'''
def q(code, t=40): 
    r=ev(H+code, t); return r.get('out', r)
print('1 enable:', q('''new Gio.Settings({schema_id:"org.gnome.mutter"}).set_boolean("workspaces-only-on-primary", false); await sleep(600);
globalThis.__cube3d._settings.set_boolean("separate-workspaces", true); await sleep(3500); return {active:sets.active, ...st(), slots:sets._slots}'''))
print('2 move WinB, WinC to monitor 2:', q('w("WinB").move_to_monitor(1); w("WinC").move_to_monitor(1); await sleep(900); return st()'))
print('3 WinC to the next workspace of monitor 2:', q('sets.moveWindow(w("WinC"), 1); await sleep(700); return {...st(), events:sets._events.slice(-8)}')); shot('sets_3')
ev('ptr.notify_absolute_motion(us(),1900,300); await sleep(300); return 1')
combo([CTRL, ALT, RIGHT], 1000)
print('4 Ctrl+Alt+Right, pointer on monitor 2:', q('return st()')); shot('sets_4')
# typing reaches both a window of monitor 1 and one of monitor 2
for t in ('WinA','WinC'):
    n0=len(lines(t[-1]))
    r=q(f'w("{t}").focus(global.get_current_time()); await sleep(500); for (const k of [0x61,0x62]) {{ kbd.notify_keyval(us(),k,Clutter.KeyState.PRESSED); await sleep(40); kbd.notify_keyval(us(),k,Clutter.KeyState.RELEASED); await sleep(40); }} await sleep(300); return {{focus:global.display.focus_window?.title, ...st()}}')
    print(f'5 typing into {t}: focus', r['focus'], 'keys received', [l for l in lines(t[-1])[n0:] if l.startswith('key')], '| current', r['current'], 'focus slot', r['focus'] if False else r.get('focus'))
ev('ptr.notify_absolute_motion(us(),300,300); await sleep(300); return 1')
combo([CTRL, ALT, RIGHT], 1000)
print('6 Ctrl+Alt+Right, pointer on monitor 1:', q('return st()')); shot('sets_6')
print('7 switch the feature off:', q('globalThis.__cube3d._settings.set_boolean("separate-workspaces", false); await sleep(1000); const m=new Gio.Settings({schema_id:"org.gnome.mutter"}); return {stuck:["WinA","WinB","WinC"].map(t=>w(t).is_on_all_workspaces()), dynamic:m.get_boolean("dynamic-workspaces"), active:wm.get_active_workspace_index(), vis:vis()}'))
print('criticals', crit()-c0)
