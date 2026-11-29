import time
from m0 import ev, S
from test_rot import shot, centroid, click_at
LOG = S + '/probe.log'
ev('global.window_group.rotation_angle_y=0; return 1')
# Re-parent the real window actor into a custom face container that carries the 3D transform
r = ev('''const a=global.get_window_actors().find(a=>a.meta_window.title==="M0Probe");
a.meta_window.move_frame(true, 340, 216);
const root=new Clutter.Actor({name:"cube-root", width:global.stage.width, height:global.stage.height});
const face=new Clutter.Actor({name:"face0", width:global.stage.width, height:global.stage.height});
root.add_child(face); Main.uiGroup.insert_child_above(root, global.window_group);
global.window_group.remove_child(a); face.add_child(a);
root.set_pivot_point(0.5,0.5); face.set_pivot_point(0.5,0.5);
root.rotation_angle_y=20; face.rotation_angle_y=25;   // nested transforms: camera yaw + face yaw
globalThis.__cube={root,face,a};
await sleep(1500);
return {parent:a.get_parent().name, vis:a.visible, ws:a.meta_window.get_workspace().index()}''')
print('reparent:', r['out'])
time.sleep(2)
print('after 2s parent:', ev('return globalThis.__cube.a.get_parent().name')['out'])
img = shot('reparent'); 
res = {}
for k,col,truth in (('red',(255,0,0),(430,280)),('blue',(26,51,229),(20,20)),('green',(0,153,0),(580,380))):
    c = centroid(img,col)
    lines = click_at(round(c[0]), round(c[1]))
    pr=[l for l in lines if l.startswith('press')]
    print(k, 'screen', (round(c[0]),round(c[1])), 'press', pr[:1], 'truth', truth)
# ticks while in face container
def last():
    t=[l for l in open(LOG).read().splitlines() if l.startswith('tick')]; return int(t[-1].split()[1])
a=last(); time.sleep(2); print('ticks/s in face container:', (last()-a)/2)
# put it back
print(ev('''const {root,face,a}=globalThis.__cube; face.remove_child(a); global.window_group.add_child(a); root.destroy(); await sleep(300); return a.get_parent().toString()''')['out'])
