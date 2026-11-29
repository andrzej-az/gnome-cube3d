#!/usr/bin/env python3
# Input probe: undecorated GTK4 window, red target square, logs pointer/button/key events with
# surface-local coordinates (undecorated => widget origin == surface origin).
import sys, time, gi
gi.require_version('Gtk', '4.0')
from gi.repository import Gtk, GLib, Gio
LOG = open(sys.argv[1], 'a', buffering=1)
TITLE = sys.argv[2] if len(sys.argv) > 2 else 'M0Probe'
BG = tuple(float(x) for x in sys.argv[3].split(',')) if len(sys.argv) > 3 else (0.85, 0.85, 0.85)
APPID = 'local.m0probe' + (sys.argv[2] if len(sys.argv) > 2 else '')
W, H = 600, 400
TARGET = (400, 250, 60, 60)  # x,y,w,h of red square (surface-local)

def log(*a): LOG.write(' '.join(str(x) for x in a) + '\n')

def draw(area, cr, w, h):
    cr.set_source_rgb(*BG); cr.paint()
    cr.set_source_rgb(0.1, 0.2, 0.9); cr.rectangle(0, 0, 40, 40); cr.fill()          # blue corner marker (0,0)
    cr.set_source_rgb(1, 0, 0); cr.rectangle(*TARGET); cr.fill()                      # red target
    cr.set_source_rgb(0, 0.6, 0); cr.rectangle(w - 40, h - 40, 40, 40); cr.fill()     # green corner marker (w,h)

def on_app(app):
    win = Gtk.ApplicationWindow(application=app, title=TITLE)
    win.set_decorated(__import__('os').environ.get('M0_DECORATED') == '1'); win.set_default_size(W, H); win.set_resizable(True)
    area = Gtk.DrawingArea(); area.set_draw_func(draw); area.set_focusable(True)
    area.set_content_width(W); area.set_content_height(H)
    m = Gtk.EventControllerMotion()
    m.connect('motion', lambda c, x, y: log('motion', round(x, 1), round(y, 1)))
    m.connect('enter', lambda c, x, y: log('enter', round(x, 1), round(y, 1)))
    m.connect('leave', lambda c: log('leave'))
    area.add_controller(m)
    g = Gtk.GestureClick(); g.set_button(0)
    g.connect('pressed', lambda c, n, x, y: log('press', c.get_current_button(), round(x, 1), round(y, 1)))
    g.connect('released', lambda c, n, x, y: log('release', c.get_current_button(), round(x, 1), round(y, 1)))
    area.add_controller(g)
    def dialog(kind):
        try:
            if kind == 'file':
                d = Gtk.FileChooserDialog(title='M0Dialog', transient_for=win, modal=True, action=Gtk.FileChooserAction.OPEN)
                d.add_button('Cancel', Gtk.ResponseType.CANCEL); d.add_button('Open', Gtk.ResponseType.ACCEPT)
            else:
                gi.require_version('GtkUnixPrint', '4.0')
                from gi.repository import GtkUnixPrint
                d = GtkUnixPrint.PrintUnixDialog(title='M0Print', transient_for=win, modal=True)
            d.connect('response', lambda dd, r: (log('dialog-response', kind, int(r)), dd.destroy()))
            d.present(); log('dialog-open', kind)
        except Exception as e:
            log('dialog-error', kind, repr(e))
    def keypress(c, kv, kc, st):
        log('key', kv)
        if kv == 0x6f: dialog('file')      # 'o'
        if kv == 0x70: dialog('print')     # 'p'
        return False
    k = Gtk.EventControllerKey(); k.connect('key-pressed', keypress)
    area.add_controller(k)
    # right-click -> popover (xdg_popup) with a button, to test popups on a transformed window
    def pop(c, n, x, y):
        p = Gtk.Popover(); b = Gtk.Button(label='POPUP-ITEM'); b.connect('clicked', lambda _b: log('popover-click') or p.popdown())
        b.set_size_request(160, 60); p.set_child(b); p.set_parent(area)
        from gi.repository import Gdk
        r = Gdk.Rectangle(); r.x = int(x); r.y = int(y); r.width = 1; r.height = 1; p.set_pointing_to(r); p.popup(); log('popup-open', round(x), round(y))
    rc = Gtk.GestureClick(); rc.set_button(3); rc.connect('pressed', pop); area.add_controller(rc)
    # frame ticks: counts compositor frame callbacks
    cnt = [0]
    def tick(w, clock):
        cnt[0] += 1
        if cnt[0] % 30 == 0: log('tick', cnt[0])
        return GLib.SOURCE_CONTINUE
    area.add_tick_callback(tick)
    GLib.timeout_add(100, lambda: area.queue_draw() or True)
    win.set_child(area); win.present(); area.grab_focus()
    log('ready')

app = Gtk.Application(application_id=APPID, flags=Gio.ApplicationFlags.NON_UNIQUE); app.connect('activate', on_app); app.run([])
