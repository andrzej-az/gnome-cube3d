import json
from m0 import ev, S
def crit(): return sum(1 for l in open(S+'/shell.log') if 'CRITICAL' in l)
def combo(keys):
    ks=','.join(hex(k) for k in keys)
    ev(f'''const ks=[{ks}]; for(const k of ks){{kbd.notify_keyval(us(),k,Clutter.KeyState.PRESSED); await sleep(30);}} await sleep(60); for(const k of [...ks].reverse()){{kbd.notify_keyval(us(),k,Clutter.KeyState.RELEASED); await sleep(30);}} await sleep(900); return 1''')
c=crit()
ev('const wm=global.workspace_manager; wm.get_workspace_by_index(0).activate(global.get_current_time()); await sleep(900); return 1')
r = ev('''const s=globalThis.__cube3d.scene; const wm=global.workspace_manager;
new Gio.Settings({schema_id:"org.gnome.desktop.wm.preferences"}).set_int("num-workspaces", 2); await sleep(2000);
return {n:wm.get_n_workspaces(), F:s.faces.length, geomN:s._geom.N, theta:s.theta, wins:global.get_window_actors().map(a=>[a.meta_window.title?.slice(0,6), a.meta_window.get_workspace()?.index(), a.get_parent().name.replace("cube3d-","")]),
 clonesPerFace:s.faces.map(f=>f.layer.get_children().filter(c=>c.toString().includes("ClutterClone")).length)}''', 40)
print('--- T5b only 2 workspaces: 4 faces (2 virtual duplicates)'); print('  ', json.dumps(r.get('out')))
seq=[]
for i in range(5):
    combo([0xffe3,0xffe9,0xff53]); seq.append(ev('const s=globalThis.__cube3d.scene; return [Math.round(s.yaw), global.workspace_manager.get_active_workspace_index()]')['out'])
print('   Ctrl+Alt+Right x5 [yaw, workspace]:', seq, '(expect ws 0,1,0,1,0 alternating)')
print('   criticals:', crit()-c)
