import json, os, sys, time, numpy as np
from PIL import Image
from m0 import ev, S
LOG = S + '/probe.log'
TRUTH = {'red': (430, 280), 'blue': (20, 20), 'green': (580, 380)}
COL = {'red': (255, 0, 0), 'blue': (26, 51, 229), 'green': (0, 153, 0)}

def shot(name):
    r = ev('''Gio._promisify(Shell.Screenshot.prototype,"screenshot","screenshot_finish");
const f=Gio.File.new_for_path(GLib.getenv("M0_DIR")+"/%s.png");const st=f.replace(null,false,Gio.FileCreateFlags.NONE,null);
await new Shell.Screenshot().screenshot(false,st);st.close(null);return 1''' % name)
    assert r['ok'], r
    return np.array(Image.open(f'{S}/run/{name}.png').convert('RGB')).astype(int)

def centroid(img, rgb, tol=40):
    m = (np.abs(img - np.array(rgb)).sum(axis=2) < tol)
    ys, xs = np.nonzero(m)
    return None if len(xs) < 20 else (xs.mean(), ys.mean(), len(xs))

def click_at(x, y):
    n0 = len(open(LOG).read().splitlines())
    r = ev(f'''ptr.notify_absolute_motion(us(),{x},{y});await sleep(250);
ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.PRESSED);await sleep(80);
ptr.notify_button(us(),Clutter.BUTTON_PRIMARY,Clutter.ButtonState.RELEASED);await sleep(250);return 1''')
    lines = open(LOG).read().splitlines()[n0:]
    return lines

def run(angle_y, angle_x=0):
    r = ev(f'''const g=global.window_group; g.set_pivot_point(0.5,0.5); g.rotation_angle_y={angle_y}; g.rotation_angle_x={angle_x}; await sleep(400); return 1''')
    assert r['ok'], r
    img = shot(f'rot_{angle_y}_{angle_x}')
    out = {}
    for k in ('red', 'blue', 'green'):
        c = centroid(img, COL[k])
        if not c: out[k] = 'not visible'; continue
        lines = click_at(round(c[0]), round(c[1]))
        pr = [l for l in lines if l.startswith('press')]
        mo = [l for l in lines if l.startswith('motion')]
        got = pr[0].split()[2:] if pr else (mo[-1].split()[1:] if mo else None)
        out[k] = {'screen_centroid': (round(c[0]), round(c[1])), 'pixels': c[2], 'press': pr[:1], 'last_motion': mo[-1:] , 'truth': TRUTH[k]}
    return out

if __name__ == '__main__':
    for a in [float(x) for x in sys.argv[1:]]:
        print('=== yaw', a); print(json.dumps(run(a), indent=1))
