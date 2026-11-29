import json, time
from m0 import ev, S
from test_m4 import *   # helpers + part 1 (re-runs part 1 on import: acceptable, prints its results)
print('\n================ part 2')
def consistent():
    r = ev('''const out=[]; for(const a of global.get_window_actors()){ const w=a.meta_window; if(w.is_on_all_workspaces()) continue; const ws=w.get_workspace()?.index(); out.push([w.title.slice(0,6), ws, a.get_parent()?.name]); }
return out.every(([t,ws,p])=>p==="cube3d-layer-"+ws) ? "ok" : out''')['out']
    return r

print('--- T11 panel is live at exactly 1:1 (flat-on), clone-only when zoomed away')
sc('s.stopAnimation(); s.setView({pitch:0, zoomDepth:0}); s.yaw=s.currentFace*s.theta; await sleep(600); return 1')
def pick(x,y): return sc(f'const a=global.stage.get_actor_at_pos(Clutter.PickMode.REACTIVE,{x},{y}); return [a?.toString().split(" ")[1], a?.get_parent()?.name ?? a?.get_parent()?.toString().split(" ")[1]]')['out']
print('   zoom 0, aligned: pick at the clock ->', pick(640,14), '| live flag', sc('return s._chromeLive')['out'])
sc('s.setView({zoomDepth:60}); await sleep(400); return 1')
print('   zoom 60:         pick at the clock ->', pick(640,14), '| live flag', sc('return s._chromeLive')['out'])
sc('s.setView({zoomDepth:0}); await sleep(400); return 1')
r = ev('''const dm=Main.panel.statusArea.dateMenu; ptr.notify_absolute_motion(us(),640,14); await sleep(300);
ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.PRESSED); await sleep(60); ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.RELEASED); await sleep(900);
const open=dm.menu.isOpen; dm.menu.close(); await sleep(300); return open''')
print('   click on the clock opens the calendar menu while the cube is open:', r['out'])

print('--- T5 dynamic workspaces while the cube is open')
sc('s.setView({pitch:12, zoomDepth:s.zoomMax*0.5}); return 1')
print('   static:  ', json.dumps({k:info()[k] for k in ('F','n','ws')}), consistent())
ev('new Gio.Settings({schema_id:"org.gnome.mutter"}).set_boolean("dynamic-workspaces", true); await sleep(1500); return 1')
i = info(); print('   dynamic on:', json.dumps({k:i[k] for k in ('F','n','ws')}), consistent())
sc('const t=%s; t.meta_window.change_workspace_by_index(wm.get_n_workspaces()-1,false); await sleep(1500); return 1' % (WIN % 'WinC'))
i = info(); print('   WinC -> trailing workspace:', json.dumps({k:i[k] for k in ('F','n','ws')}), consistent(), [w for w in i['wins'] if w[0]=='WinC'])
sc('const t=%s; t.meta_window.change_workspace_by_index(0,false); await sleep(1500); return 1' % (WIN % 'WinC'))
i = info(); print('   WinC -> ws0:', json.dumps({k:i[k] for k in ('F','n','ws')}), consistent())
ev('new Gio.Settings({schema_id:"org.gnome.mutter"}).set_boolean("dynamic-workspaces", false); await sleep(500); const wm=global.workspace_manager; while(wm.get_n_workspaces()<4) wm.append_new_workspace(false, global.get_current_time()); await sleep(1500); return 1')
i = info(); print('   back to static 4:', json.dumps({k:i[k] for k in ('F','n','ws')}), consistent())
sc('const t=%s; t.meta_window.change_workspace_by_index(1,false); await sleep(400); return 1' % (WIN % 'WinC'))
sc('const t=%s; t.meta_window.change_workspace_by_index(2,false); await sleep(400); wm.get_workspace_by_index(0).activate(global.get_current_time()); await sleep(900); return 1' % (WIN % 'WinC'))

print('--- T6 drag a window to the screen edge: it moves to the neighbour workspace and the cube turns')
def edge_drag(title, edge_x, hold=1000):
    return ev(f'''const t={WIN % title}; const v=t.get_children()[0].get_abs_allocation_vertices(); const x=(v[0].x+v[3].x)/2, y=(v[0].y+v[3].y)/2;
kbd.notify_keyval(us(),{SUPER},Clutter.KeyState.PRESSED); await sleep(100);
ptr.notify_absolute_motion(us(),x,y); await sleep(250);
ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.PRESSED); await sleep(150);
const steps=12; for(let i=1;i<=steps;i++){{ptr.notify_absolute_motion(us(),x+(({edge_x})-x)*i/steps,y); await sleep(40);}}
await sleep({hold}); ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.RELEASED); await sleep(300);
kbd.notify_keyval(us(),{SUPER},Clutter.KeyState.RELEASED); await sleep(900); return 1''')
sc('s.setView({pitch:12, zoomDepth:s.zoomMax*0.4}); await sleep(500); return 1')
print('   before:', json.dumps({k:info()[k] for k in ('face','ws')}), [w for w in info()['wins'] if w[0]=='WinA'])
edge_drag('WinA', 1279)
i = info(); print('   WinA dragged to the right edge:', json.dumps({k:i[k] for k in ('face','ws')}), [w for w in i['wins'] if w[0]=='WinA'], consistent())
edge_drag('WinA', 0)
i = info(); print('   then to the left edge:', json.dumps({k:i[k] for k in ('face','ws')}), [w for w in i['wins'] if w[0]=='WinA'], consistent())
print('   wrap: from workspace 1 drag left edge ->')
edge_drag('WinA', 0)
i = info(); print('  ', json.dumps({k:i[k] for k in ('face','ws')}), [w for w in i['wins'] if w[0]=='WinA'], consistent())
edge_drag('WinA', 1279)
sc('wm.get_workspace_by_index(0).activate(global.get_current_time()); await sleep(900); return 1')

print('--- T7 move window with the workspace shortcut (wraps)')
print('   bindings:', ev('const g=new Gio.Settings({schema_id:"org.gnome.desktop.wm.keybindings"}); return [g.get_strv("move-to-workspace-right"), g.get_strv("move-to-workspace-left")]')['out'])
sc('const t=%s; t.meta_window.change_workspace_by_index(3,false); await sleep(400); wm.get_workspace_by_index(3).activate(global.get_current_time()); await sleep(1000); t.meta_window.activate(global.get_current_time()); await sleep(500); return 1' % (WIN % 'WinA'))
print('   before: ws', info()['ws'], [w for w in info()['wins'] if w[0]=='WinA'])
combo([CTRL, SHIFT, ALT, RIGHT], 1200)
i = info(); print('   after Ctrl+Shift+Alt+Right on the last workspace:', json.dumps({k:i[k] for k in ('face','ws')}), [w for w in i['wins'] if w[0]=='WinA'], consistent())
combo([CTRL, SHIFT, ALT, LEFT], 1200)
i = info(); print('   after Ctrl+Shift+Alt+Left (back, wraps):', json.dumps({k:i[k] for k in ('face','ws')}), [w for w in i['wins'] if w[0]=='WinA'], consistent())
sc('const t=%s; t.meta_window.change_workspace_by_index(0,false); wm.get_workspace_by_index(0).activate(global.get_current_time()); await sleep(1200); return 1' % (WIN % 'WinA'))
