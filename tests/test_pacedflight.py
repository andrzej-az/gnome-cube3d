# Workspace-switch flight under load: with every frame slowed to ~80 ms the flight must still show all
# its steps (small turn per frame, more time), and at normal speed it keeps its usual length.
# Run in a single-monitor shell:  python3 test_pacedflight.py
from m0 import ev, S
def crit(): return sum(1 for l in open(S+'/shell.log') if 'CRITICAL' in l or 'JS ERROR' in l)
for i in range(3): ev('Main.overview.hide(); await sleep(800); return 1')
c0 = crit()
H = 'const c=globalThis.__cube3d; const wm=global.workspace_manager;'
def q(s, t=90):
    r = ev(H+s, t)
    if not r.get('ok'): print('ERROR', r.get('error', '')[:400])
    return r.get('out')
q('const m=new Gio.Settings({schema_id:"org.gnome.mutter"}); m.set_boolean("dynamic-workspaces", false); new Gio.Settings({schema_id:"org.gnome.desktop.wm.preferences"}).set_int("num-workspaces",4); await sleep(1200); return 1')
def flight(load_ms):
    return q(f'''const yaws=[]; let busy=null; const LOAD={load_ms};
const bp=global.stage.connect("before-paint",()=>{{ if(LOAD>0 && c.scene.isOpen){{ const t=GLib.get_monotonic_time(); while(GLib.get_monotonic_time()-t<LOAD*1000); }} }});
const ap=global.stage.connect("after-paint",()=>{{ if(c.scene.isOpen) yaws.push([GLib.get_monotonic_time()/1000, c.scene.yaw]); }});
const ks=[0xffe3,0xffe9,0xff53]; for(const k of ks){{kbd.notify_keyval(us(),k,Clutter.KeyState.PRESSED); await sleep(30);}} await sleep(40); for(const k of [...ks].reverse()){{kbd.notify_keyval(us(),k,Clutter.KeyState.RELEASED); await sleep(30);}}
for(let i=0;i<200 && !c.scene.isOpen;i++) await sleep(10);
for(let i=0;i<400 && c.scene.isOpen;i++) await sleep(25);
global.stage.disconnect(bp); global.stage.disconnect(ap);
const th=c.scene._geom?.theta ?? 90; const steps=[]; for(let i=1;i<yaws.length;i++) steps.push(Math.abs(yaws[i][1]-yaws[i-1][1]));
const distinct=new Set(yaws.map(y=>Math.round(y[1]*10))).size;
return {{frames:yaws.length, distinct, maxStep:Math.round(Math.max(0,...steps)*10)/10, ms:yaws.length? Math.round(yaws[yaws.length-1][0]-yaws[0][0]):0, act:wm.get_active_workspace_index()}}''')
res = []
def check(name, ok): res.append(bool(ok)); print(('PASS ' if ok else 'FAIL ') + name)
normal = flight(0); print('normal speed:', normal)
loaded = flight(80); print('every frame ~80 ms:', loaded)
check('normal speed: smooth (largest turn per frame under 15 degrees)', normal and normal['maxStep'] < 15)
check('under load: every step shown (largest turn per frame under 15 degrees)', loaded and loaded['maxStep'] < 15)
check('under load: at least 15 distinct cube positions drawn', loaded and loaded['distinct'] >= 15)
check('under load the flight takes longer instead of skipping', loaded and normal and loaded['ms'] > normal['ms'])
check('both flights reached the next workspace', normal and loaded and loaded['act'] == (normal['act'] + 1) % 4)
n = crit() - c0; check(f'no criticals ({n})', n == 0)
print(f'{sum(res)}/{len(res)} passed')
