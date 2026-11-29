import json, time
from m4lib import *
from m0 import ev, S
def consistent():
    return ev('''const out=[]; for(const a of global.get_window_actors()){ const w=a.meta_window; if(w.is_on_all_workspaces()) continue; const ws=w.get_workspace()?.index(); out.push([(w.title ?? "popup").slice(0,6), ws, a.get_parent()?.name]); }
return out.every(([t,ws,p])=>p==="cube3d-face-"+ws) ? "ok" : out''')['out']
ev('new Gio.Settings({schema_id:"org.gnome.desktop.wm.preferences"}).set_boolean("resize-with-right-button", true); await sleep(300); return 1')
sc('wm.get_workspace_by_index(0).activate(global.get_current_time()); await sleep(800); return 1')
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
