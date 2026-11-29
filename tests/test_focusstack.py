# Focus and stacking of a monitor's windows must survive moving the focus to the other monitor and back.
from m0 import ev, S
def crit(): return sum(1 for l in open(S+'/shell.log') if 'CRITICAL' in l or 'JS ERROR' in l)
for i in range(3): ev('Main.overview.hide(); await sleep(800); return 1')
c0 = crit()
H = '''const N=["WinA","WinB","WinC","WinD","WinE"]; const a=t=>global.get_window_actors().find(x=>x.meta_window.title.startsWith(t)); const w=t=>a(t).meta_window; const wm=global.workspace_manager; const sets=globalThis.__cube3d.sets;
const order=()=>global.display.sort_windows_by_stacking(N.map(w)).map(x=>x.title.slice(3,4)).join(">");
const st=()=>({focus:global.display.focus_window?.title?.slice(3,4), stack:order(), mon:N.map(t=>w(t).get_monitor()).join(""), ws:N.map(t=>w(t).get_workspace()?.index()).join(""), stuck:[...sets._stuck].map(x=>x.title.slice(3,4)).join(""), cur:sets._current, fk:sets._focusK});
const click=async (x,y)=>{ ptr.notify_absolute_motion(us(),x,y); await sleep(250); ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.PRESSED); await sleep(80); ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.RELEASED); await sleep(700); };
'''
def q(code, t=60):
    r = ev(H+code, t); return r.get('out', r)
print('1 setup (A..D on monitor 1 cascaded, E on monitor 2):', q('''new Gio.Settings({schema_id:"org.gnome.mutter"}).set_boolean("workspaces-only-on-primary", false); await sleep(600);
globalThis.__cube3d._settings.set_boolean("separate-workspaces", true); await sleep(3500);
w("WinE").move_to_monitor(1); await sleep(900);
N.slice(0,4).forEach((t,i)=>w(t).move_frame(true, 40+i*60, 40+i*50)); w("WinE").move_frame(true,1400,200); await sleep(400);
for (const t of ["WinA","WinB","WinC","WinD"]) { w(t).focus(global.get_current_time()); w(t).raise(); await sleep(300); }
w("WinB").focus(global.get_current_time()); w("WinB").raise(); await sleep(600); return st()'''))
for rnd in range(3):
    print(f'{rnd+2}a before (B on top and focused):', q('return st()'))
    print(f'{rnd+2}b click on the window on monitor 2:', q('const r=w("WinE").get_frame_rect(); await click(r.x+30,r.y+30); return st()'))
    print(f'{rnd+2}c click back on B (visible top-left area of B):', q('const r=w("WinB").get_frame_rect(); await click(r.x+300,r.y+200); return st()'))
print('criticals new:', crit()-c0)
