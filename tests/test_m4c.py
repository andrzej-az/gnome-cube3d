import json, time
from m4lib import *
from m0 import ev, S
def consistent():
    return ev('''const out=[]; for(const a of global.get_window_actors()){ const w=a.meta_window; if(w.is_on_all_workspaces()) continue; const ws=w.get_workspace()?.index(); out.push([(w.title ?? "popup").slice(0,6), ws, a.get_parent()?.name]); }
return out.every(([t,ws,p])=>p==="cube3d-layer-"+ws) ? "ok" : out''')['out']
print('state', json.dumps({k:info()[k] for k in ('open','F','n','ws')}))
for i in range(3): ev('Main.overview.hide(); await sleep(1000); return 1')
sc('wm.get_workspace_by_index(0).activate(global.get_current_time()); await sleep(900); return 1')
sc('const t=%s; t.meta_window.change_workspace_by_index(0,false); await sleep(400); return 1' % (WIN % 'WinA'))
sc('s.setView({pitch:12, zoomDepth:s.zoomMax*0.4}); s.stopAnimation(); s.yaw=s.currentFace*s.theta; await sleep(600); return 1')

print('--- T6 drag a window to the screen edge: it moves to the neighbour workspace and the cube turns')
def edge_drag(title, edge_x, hold=1000):
    return ev(f'''const t={WIN % title}; const v=t.get_children()[0].get_abs_allocation_vertices(); const x=(v[0].x+v[3].x)/2, y=(v[0].y+v[3].y)/2;
kbd.notify_keyval(us(),{SUPER},Clutter.KeyState.PRESSED); await sleep(100);
ptr.notify_absolute_motion(us(),x,y); await sleep(250);
ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.PRESSED); await sleep(150);
const steps=12; for(let i=1;i<=steps;i++){{ptr.notify_absolute_motion(us(),x+(({edge_x})-x)*i/steps,y); await sleep(40);}}
await sleep({hold}); ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.RELEASED); await sleep(300);
kbd.notify_keyval(us(),{SUPER},Clutter.KeyState.RELEASED); await sleep(1200); return 1''')
def a_state():
    i = info(); r = ev('''const r=global.get_window_actors().find(a=>a.meta_window.title.startsWith("WinA")).meta_window.get_frame_rect(); return [r.x,r.y,r.width,r.height]''')['out']
    return json.dumps({k:i[k] for k in ('face','ws')}), [w for w in i['wins'] if w[0]=='WinA'], 'rect', r, consistent()
print('   before:', *a_state())
edge_drag('WinA', 1279); print('   right edge: ', *a_state())
edge_drag('WinA', 0);    print('   left edge:  ', *a_state())
edge_drag('WinA', 0);    print('   left edge, wraps to the last workspace:', *a_state())
edge_drag('WinA', 1279); print('   right edge, wraps back:', *a_state())
sc('const t=%s; t.meta_window.change_workspace_by_index(0,false); wm.get_workspace_by_index(0).activate(global.get_current_time()); await sleep(1200); return 1' % (WIN % 'WinA'))

print('--- T8 popup and dialog on a face while the cube is open (zoomed out and tilted)')
sc('s.setView({pitch:12, zoomDepth:s.zoomMax*0.4}); s.stopAnimation(); s.yaw=s.currentFace*s.theta; await sleep(600); return 1')
nA = len(lines('WinA'))
click_win('WinA', -120, -30, 'SECONDARY')
i = info(); pop = [w for w in i['wins'] if w[0] not in ('WinA','WinB','WinC')]
print('   popup window adopted:', pop, '| consistent', consistent())
r = ev('''const t=global.get_window_actors().find(a=>!["WinA","WinB","WinC"].some(n=>a.meta_window.title?.startsWith(n))); if(!t) return null;
const v=t.get_children()[0].get_abs_allocation_vertices(); const x=(v[0].x+v[3].x)/2, y=(v[0].y+v[3].y)/2;
ptr.notify_absolute_motion(us(),x-15,y); await sleep(300); ptr.notify_absolute_motion(us(),x,y); await sleep(300);
ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.PRESSED); await sleep(60); ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.RELEASED); await sleep(600); return [x,y]''')
print('   click on the popup button:', [l for l in lines('WinA')[nA:] if l.startswith(('popup','popover'))])
# dialog: focus WinA, press 'o'
nA = len(lines('WinA'))
click_win('WinA', 60, 60)
ev('kbd.notify_keyval(us(),0x6f,Clutter.KeyState.PRESSED); await sleep(50); kbd.notify_keyval(us(),0x6f,Clutter.KeyState.RELEASED); await sleep(2500); return 1')
i = info(); dlg = [w for w in i['wins'] if w[0] not in ('WinA','WinB','WinC')]
print('   file chooser dialog opened:', [l for l in lines('WinA')[nA:] if l.startswith('dialog')], '| adopted:', dlg, '| consistent', consistent())
r = ev('''const t=global.get_window_actors().find(a=>a.meta_window.title==="M0Dialog"); if(!t) return null; const w=t.meta_window;
const v=t.get_children()[0].get_abs_allocation_vertices(); return {transientFor: w.get_transient_for()?.title, type: w.window_type, focus: global.display.focus_window?.title, onFront: t.get_parent().name, screen:[v[0].x,v[0].y,v[3].x,v[3].y].map(Math.round)}''')
print('   dialog:', json.dumps(r['out']))
ev('kbd.notify_keyval(us(),0xff1b,Clutter.KeyState.PRESSED); await sleep(50); kbd.notify_keyval(us(),0xff1b,Clutter.KeyState.RELEASED); await sleep(1500); return 1')
print('   Escape closes it:', [l for l in lines('WinA')[nA:] if l.startswith('dialog-response')], '| windows now', len(info()['wins']), consistent())

print('--- T10 resize a front-face window (Super + right drag, +60/+40 px)')
def rsz(yaw_zoom):
    sc(f'{yaw_zoom}; await sleep(500); return 1')
    r = ev('''const t=%s; const r=t.meta_window.get_frame_rect(); const v=t.get_children()[0].get_abs_allocation_vertices();
const x=v[3].x-20, y=v[3].y-20; const b=[r.width,r.height];
kbd.notify_keyval(us(),0xffeb,Clutter.KeyState.PRESSED); await sleep(100); ptr.notify_absolute_motion(us(),x,y); await sleep(250);
ptr.notify_button(us(),Clutter.BUTTON_SECONDARY,Clutter.ButtonState.PRESSED); await sleep(150);
for(let i=1;i<=10;i++){ptr.notify_absolute_motion(us(),x+6*i,y+4*i); await sleep(40);}
await sleep(150); ptr.notify_button(us(),Clutter.BUTTON_SECONDARY,Clutter.ButtonState.RELEASED); await sleep(200);
kbd.notify_keyval(us(),0xffeb,Clutter.KeyState.RELEASED); await sleep(500); const r2=t.meta_window.get_frame_rect(); return {before:b, after:[r2.width,r2.height]}''' % (WIN % 'WinA'))
    return r['out']
print('   flat-on 1:1:', rsz('s.setView({pitch:0, zoomDepth:0}); s.stopAnimation(); s.yaw=s.currentFace*s.theta'))
print('   zoomed out + tilted:', rsz('s.setView({pitch:12, zoomDepth:s.zoomMax*0.4}); s.yaw=s.currentFace*s.theta'))
