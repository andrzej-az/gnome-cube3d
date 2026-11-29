import json, os, sys, time
S = os.environ.get('M0S', '/tmp/claude-1000/-home-az--claude-spares-spare-g7I7kV/205bf718-92b2-4922-bb28-20316878b988/scratchpad/m0')
RUN = S + '/run'
def ev(code, timeout=20):
    try: seq = json.load(open(RUN + '/res.json'))['seq']
    except Exception: seq = 0
    tmp = RUN + '/cmd.tmp'; open(tmp, 'w').write(code); os.rename(tmp, RUN + '/cmd.js')
    t0 = time.time()
    while time.time() - t0 < timeout:
        time.sleep(0.1)
        try:
            r = json.load(open(RUN + '/res.json'))
            if r['seq'] > seq: return r
        except Exception: pass
    return {'ok': False, 'error': 'timeout'}
if __name__ == '__main__':
    print(json.dumps(ev(sys.argv[1]), indent=1))
