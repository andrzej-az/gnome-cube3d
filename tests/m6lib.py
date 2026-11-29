import numpy as np
from m0 import ev, S
from test_rot import shot

# JS: build a test "cube face" overlay for monitor index MI. shear=True moves the vanishing point
# to the monitor centre. Returns nothing; actors are kept in globalThis.__m6.
BUILD = '''
const mi=%(mi)d, shear=%(shear)s, yaw=%(yaw)s, tz=%(tz)s, ap=%(ap)s;
const st=global.stage, m=Main.layoutManager.monitors[mi];
globalThis.__m6 ??= [];
const fovy=st.perspective.fovy*Math.PI/180, d=st.height/(2*Math.tan(fovy/2));
const R=(x,y,w,h,c)=>new St.Widget({x,y,width:w,height:h,style:'background-color: '+c});
const back=R(m.x,m.y,m.width,m.height,'rgb(10,10,10)');
const outer=new Clutter.Actor({width:st.width,height:st.height});
if (shear) {
  const a=-((m.x+m.width/2)-st.width/2)/d, b=-((m.y+m.height/2)-st.height/2)/d;
  const M=new Graphene.Matrix(); M.init_from_float([1,0,0,0, 0,1,0,0, a,b,1,0, 0,0,0,1]);
  outer.set_transform(M);
}
const root=new Clutter.Actor({width:st.width,height:st.height});
root.set_pivot_point((m.x+m.width/2)/st.width,(m.y+m.height/2)/st.height); root.pivot_point_z=-ap;
root.rotation_angle_y=-yaw; root.translation_z=-tz;
const face=R(m.x,m.y,m.width,m.height,'rgb(40,60,140)');
for (let i=0;i<=m.width;i+=100){ face.add_child(R(i,0,2,m.height,'rgb(255,255,255)')); }
for (let j=0;j<=m.height;j+=100){ face.add_child(R(0,j,m.width,2,'rgb(255,200,0)')); }
face.add_child(R(50,50,200,120,'rgb(230,40,40)'));
root.add_child(face); outer.add_child(root);
Main.uiGroup.add_child(back); Main.uiGroup.add_child(outer);
globalThis.__m6.push(back,outer);
return 1'''
def build(mi, shear, yaw=35, tz=300, ap=400):
    r = ev(BUILD % dict(mi=mi, shear='true' if shear else 'false', yaw=yaw, tz=tz, ap=ap))
    assert r['ok'], r
def clear():
    ev('for (const a of globalThis.__m6??[]) a.destroy(); globalThis.__m6=[]; return 1')
def crop(img, mon):
    x = mon['x']; return img[mon['y']:mon['y']+mon['height'], x:x+mon['width']]
def diff(a, b): return int((np.abs(a-b).sum(axis=2) > 30).sum())
