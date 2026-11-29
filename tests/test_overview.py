# Overview with separate workspaces per monitor: each monitor shows only its own workspaces.
from m0 import ev, S
from test_rot import shot
def crit(): return sum(1 for l in open(S+'/shell.log') if 'CRITICAL' in l or 'JS ERROR' in l)
for i in range(3): ev('Main.overview.hide(); await sleep(800); return 1')
c0 = crit()
H = '''const a=t=>global.get_window_actors().find(x=>x.meta_window.title.startsWith(t)); const w=t=>a(t).meta_window; const wm=global.workspace_manager; const sets=globalThis.__cube3d.sets;
const dump=()=>{ const out={views:[],thumbs:[]}; const walk=(x)=>{ const n=x.constructor.name;
  if(n==="WorkspacesView") out.views.push({mon:x._monitorIndex, ws:x._workspaces.map(y=>[y.metaWorkspace.index(), y._windows.length]), adj:[Math.round(x._scrollAdjustment.value*100)/100, x._scrollAdjustment.upper], active:x.getActiveWorkspace()?.metaWorkspace.index()});
  if(n==="ThumbnailsBox") out.thumbs.push({mon:x._monitorIndex, ws:x._thumbnails.map(y=>[y.metaWorkspace.index(), y._windows.length]), adjv:Math.round(x._scrollAdjustment.value*100)/100});
  for(const c of x.get_children()) walk(c); };
  walk(Main.layoutManager.overviewGroup); return out; };
'''
def q(code, t=40):
    r = ev(H+code, t); return r.get('out', r)
print('1 setup:', q('''new Gio.Settings({schema_id:"org.gnome.mutter"}).set_boolean("workspaces-only-on-primary", false); await sleep(600);
globalThis.__cube3d._settings.set_boolean("separate-workspaces", true); await sleep(3500);
w("WinB").move_to_monitor(1); await sleep(600); sets.moveWindow(w("WinC"),1); await sleep(900);
return {n:wm.get_n_workspaces(), cur:sets._current, slots:sets._slots}''', 60))
print('2 overview open:', q('Main.overview.show(); await sleep(2500); return dump()'))
shot('ov_filter1')
print('3 switch monitor 2 to its next workspace:', q('sets.setCurrent(1, 3); await sleep(1500); return {cur:sets._current, ...dump()}'))
shot('ov_filter2')
print('4 click the 3rd thumbnail of monitor 2:', q('''const b=Main.overview._overview.controls._thumbnailsBox; 
let box=null; const walk=x=>{ if(x.constructor.name==="ThumbnailsBox" && x._monitorIndex===1) box=x; for(const c of x.get_children()) walk(c); }; walk(Main.layoutManager.overviewGroup);
const t=box._thumbnails[2]; box._activateThumbnailAtPoint(t.x+t.width/2,t.y+t.height/2,global.get_current_time()); await sleep(1500);
return {cur:sets._current, active:wm.get_active_workspace_index(), ...dump()}'''))
shot('ov_filter3')
print('5 close overview:', q('Main.overview.hide(); await sleep(1200); return {cur:sets._current, vis:["WinA","WinB","WinC"].map(t=>a(t).visible)}'))
print('6 feature off, overview shows all workspaces again:', q('''globalThis.__cube3d._settings.set_boolean("separate-workspaces", false); await sleep(1500); Main.overview.show(); await sleep(2500); const d=dump(); Main.overview.hide(); await sleep(1000); return d'''))
print('criticals new:', crit()-c0)
