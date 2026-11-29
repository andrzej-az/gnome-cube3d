from m0 import ev, S
def crit(): return sum(1 for l in open(S+'/shell.log') if 'CRITICAL' in l or 'JS ERROR' in l)
ev('''const em=Main.extensionManager; const u="cube3d@andrzej-az.github.io"; const e0=globalThis.__cube3d; if(e0?.scene?.isOpen){e0.exit({animate:false}); await sleep(600);} em.disableExtension(u); await sleep(1200); em.enableExtension(u); await sleep(2000); Main.overview.hide(); await sleep(900); return 1''')
c0=crit()
r=ev('''const e=globalThis.__cube3d, s=e.scene; if (s.isOpen) { e.exit({animate:false}); await sleep(700); }
e.enter({animate:false}); await sleep(900); s.stopAnimation();
const out=[]; let bad=0, total=0;
for (const yaw of [0, 20, 45]) for (const zoom of [100, 250, 400]) for (const pitch of [-60,-35,-25,-15,0,15,25,35,60]) {
  s.yaw=yaw; s.setView({pitch, zoomDepth:zoom}); await sleep(120);
  for (const v of s._views) for (const name of ["top","bottom"]) {
    const t=v.capTris[name][0]; const analytic=t.visible;
    const was=t.visible; t.visible=true; const p=t.get_abs_allocation_vertices(); t.visible=was;
    const area=(p[1].x-p[0].x)*(p[2].y-p[0].y)-(p[2].x-p[0].x)*(p[1].y-p[0].y);
    const oracle=area>4; total++;
    if (analytic!==oracle) { bad++; if (out.length<8) out.push([yaw,zoom,pitch,name,analytic,oracle,Math.round(area)]); }
  }
}
e.exit({animate:false}); return {views:s._views.length, total, mismatches:bad, examples:out}''', 120)
print(r.get('out', r))
print('errors', crit()-c0)
