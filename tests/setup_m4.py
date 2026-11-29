from m4lib import *
# ---- setup: 4 static workspaces; A on ws0, B ws1, C ws2
print(ev('''new Gio.Settings({schema_id:"org.gnome.mutter"}).set_boolean("dynamic-workspaces", false); await sleep(300);
const wm=global.workspace_manager; while(wm.get_n_workspaces()<4) wm.append_new_workspace(false, global.get_current_time()); await sleep(300);
const f=t=>global.get_window_actors().find(a=>a.meta_window.title.startsWith(t)).meta_window;
f("WinB").change_workspace_by_index(1,false); f("WinC").change_workspace_by_index(2,false); await sleep(400);
wm.get_workspace_by_index(0).activate(global.get_current_time()); Main.overview.hide(); await sleep(1500); return 1''').get('error',''))
for i in range(3): ev('Main.overview.hide(); await sleep(1000); return 1')
ev('globalThis.__cube3d.enter({animate:false}); const s=globalThis.__cube3d.scene; s.setView({pitch:12, zoomDepth:s.zoomMax*0.5}); await sleep(700); return 1')
ev('globalThis.__cube3d.enter({animate:false}); const s=globalThis.__cube3d.scene; s.setView({pitch:12, zoomDepth:s.zoomMax*0.5}); await sleep(700); return 1')
print('setup done')
