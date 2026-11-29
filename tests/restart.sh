#!/bin/bash
# Restart the isolated headless session and the three coloured probe windows.
S=${M0S:-/tmp/claude-1000/-home-az--claude-spares-spare-g7I7kV/205bf718-92b2-4922-bb28-20316878b988/scratchpad/m0}
cd "$(dirname "$0")"
pkill -f 'probe[.]py /tmp'; pkill -f 'run_shell[.]sh'; pkill -f 'gnome-shell --headles[s]'; sleep 2
rm -rf $S/run $S/cfg $S/data $S/cache $S/state
# optional extra extensions for the test session, e.g. EXTRA=dash-to-panel@jderose9.github.com
for u in $EXTRA; do export M0_EXTRA="$M0_EXTRA, '$u'"; export M0_EXTRA_LINK="$M0_EXTRA_LINK $u"; done
(nohup ./run_shell.sh $S > $S/shell.log 2>&1 &); sleep 9
for spec in "A 0.95,0.8,0.8" "B 0.8,0.95,0.8" "C 0.8,0.8,0.95"; do
  set -- $spec
  (WAYLAND_DISPLAY=wayland-m0 GDK_BACKEND=wayland GSK_RENDERER=cairo GTK_A11Y=none nohup python3 probe.py $S/probe_$1.log Win$1 $2 > $S/probe_$1.out 2>&1 &); sleep 2
done
echo restarted
