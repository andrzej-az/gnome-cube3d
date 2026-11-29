# During a workspace-switch flight the face of the old workspace keeps the old panel: with dash-to-panel
# listing only the windows of the current workspace, its taskbar must not change right after the switch.
# Run in a two-monitor shell with EXTRA=dash-to-panel@jderose9.github.com:  python3 test_panelfreeze.py
import numpy as np
from m0 import ev, S
from test_rot import shot
def crit(): return sum(1 for l in open(S+'/shell.log') if 'CRITICAL' in l or 'JS ERROR' in l)
for i in range(3): ev('Main.overview.hide(); await sleep(800); return 1')
c0 = crit()
H = 'const c=globalThis.__cube3d; const wm=global.workspace_manager; const w=t=>global.get_window_actors().find(a=>a.meta_window.title.startsWith(t)).meta_window;'
def q(s, t=60):
    r = ev(H+s, t)
    if not r.get('ok'): print('ERROR', r.get('error')[:400])
    return r.get('out')
print('setup:', q('''const d=new Gio.Settings({schema_id:"org.gnome.shell.extensions.dash-to-panel"}); d.set_boolean("isolate-workspaces",true); d.set_boolean("isolate-monitors",true); d.set_boolean("group-apps",false);
new Gio.Settings({schema_id:"org.gnome.mutter"}).set_boolean("workspaces-only-on-primary", false); await sleep(400); c._settings.set_boolean("separate-workspaces", true); await sleep(4000);
c.sets._rec.get(w("WinC")).ws=2; c.sets.apply(); await sleep(1500); return {cur:c.sets._current, wsC:c.sets.workspaceOf(w("WinC"))}'''))
# panel strip of monitor 1 (dash-to-panel at the bottom)
Y0, Y1, X0, X1 = 752, 800, 0, 1280
def strip(img): return img[Y0:Y1, X0:X1]
def diff(a, b): return int((np.abs(a - b).sum(axis=2) > 40).sum())
q('ptr.notify_absolute_motion(us(),600,300); await sleep(400); return 1')
before = strip(shot('pf_before'))
# press; capture a frame right after the switch (the cube has hardly turned) with the stage's own paint
r = q('''let grabbed=null, faces=null; const sid=global.window_manager.connect("switch-workspace",()=>{ global.window_manager.disconnect(sid);
  const sc=c.scene; const v=sc._focusViewObj(); const fromF=v.faces[sc._faceIndexOfWs(v,0)], toF=v.faces[sc._faceIndexOfWs(v,2)];
  faces={from:fromF.chromeClones.map(x=>x.constructor.name), to:toF.chromeClones.map(x=>x.constructor.name), realHidden:sc._chromeState.every(s=>s.a.opacity===0), frozen:sc._chromeFrozen};
  const id=global.stage.connect("after-paint",()=>{ global.stage.disconnect(id); grabbed=c.scene.yaw; GLib.idle_add(GLib.PRIORITY_HIGH,()=>{ Gio._promisify(Shell.Screenshot.prototype,"screenshot","screenshot_finish");
    const f=Gio.File.new_for_path(GLib.getenv("M0_DIR")+"/pf_during.png"); const st=f.replace(null,false,Gio.FileCreateFlags.NONE,null); new Shell.Screenshot().screenshot(false,st).then(()=>st.close(null)); return GLib.SOURCE_REMOVE; }); }); });
const ks=[0xffe3,0xffe9,0xff53]; for(const k of ks){kbd.notify_keyval(us(),k,Clutter.KeyState.PRESSED); await sleep(30);} await sleep(40); for(const k of [...ks].reverse()){kbd.notify_keyval(us(),k,Clutter.KeyState.RELEASED); await sleep(30);}
await sleep(2000); return {yawAtGrab:grabbed, faces, cur:c.sets._current, open:c.scene.isOpen, after:{frozen:c.scene._chromeFrozen}}''')
print('press:', r)
from PIL import Image
during = strip(np.array(Image.open(f'{S}/run/pf_during.png').convert('RGB')).astype(int))
after = strip(shot('pf_after'))
d_before_after, d_before_during, d_during_after = diff(before, after), diff(before, during), diff(during, after)
print(f'panel pixels changed: before->after {d_before_after}, before->during {d_before_during}, during->after {d_during_after}')
Image.fromarray(np.concatenate([before, during, after]).astype('uint8')).save(f'{S}/run/pf_strips.png')
ok_list_changes = d_before_after > 200                    # the window list really changes with the switch
f = r['faces'] or {}
ok_frozen = (f.get('from') and all(n != 'Clutter_Clone' for n in f['from']) and f.get('to') and all(n == 'Clutter_Clone' for n in f['to'])
             and f.get('realHidden') and f.get('frozen'))   # old face: still pictures, new face: live copies, real panels hidden
print('faces at the switch:', f, '(strips before / right after the switch / after the flight saved as pf_strips.png)')
print(('PASS' if ok_list_changes else 'FAIL'), 'the taskbar shows a different window list after the switch')
print(('PASS' if ok_frozen else 'FAIL'), 'at the switch the old face shows still pictures of the panels, the new face live copies')
print(('PASS' if r['after']['frozen'] is False and not r['open'] else 'FAIL'), 'after the flight the cube is closed and nothing stays frozen')
print('criticals', crit() - c0)
