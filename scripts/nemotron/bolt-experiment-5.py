"""Hand off a held sunrise scene and play the Hyades projection in place."""
import json, math, runpy, sys, time
from pathlib import Path
from uuid import uuid4
H = Path(__file__).resolve().parent
helpers = runpy.run_path(str(H/'bolt-experiment-4.py'))
call, sky = helpers['call'], helpers['sky']
native, window, check_start = (helpers[k] for k in ('native','window','check_start'))

def pairs(scene):
    m = next(x['value'] for x in scene['measurements'] if 'Hyades member directions and pair separations' in x['name'])
    start, end = m['samples'][0], m['samples'][-1]
    if (start['elapsedYears'], end['elapsedYears']) != (0, 190000):
        raise RuntimeError('Unexpected measurement endpoints.')
    names = {p['id']: p['name'] for p in start['positions']}
    initial = {p['pair']: p['degrees'] for p in start['separations']}
    final = {p['pair']: p['degrees'] for p in end['separations']}
    def describe(pair):
        return {'stars':[names[i] for i in pair.split(' / ')], 'catalogPair':pair,
                'beforeDeg':initial[pair], 'afterDeg':final[pair]}
    if initial.keys() != final.keys() or not all(math.isfinite(v) for v in [*initial.values(), *final.values()]):
        raise RuntimeError('Invalid pair measurements.')
    ordered = sorted(initial, key=lambda k:final[k]-initial[k])
    inward, outward = ordered[0], ordered[-1]
    if not final[inward] < initial[inward] or not final[outward] > initial[outward]:
        raise RuntimeError('Measurements do not show both directions of change.')
    return end, m['fovDeg'], describe(inward), describe(outward)

def main(preflight):
    state = sky()
    active = state.get('activeScenario')
    if active not in (None,'sunrise-year'):
        raise RuntimeError(f'Unexpected active scenario {active!r}; no changes made.')
    if any(p.exists() for p in (helpers['rt']/'mars-in-place-recovery.ini', H/'mars-cinematic-recovery.ini')):
        raise RuntimeError('Mars recovery marker exists; no changes made.')
    win = window()
    print(f'Connected; activeScenario={active!r}; window={win}',flush=True)
    if preflight:
        return
    if active and call('/api/celestial/handoff', {}).get('released') is not True:
        raise RuntimeError('Sunrise handoff not verified.')
    if check_start() != win:
        raise RuntimeError('Native window changed during handoff.')
    journal = str(uuid4())
    print('Preparing Hyades; journal='+journal, flush=True)
    response = call('/api/run', {'demo':'celestial','scenario':'star_cluster','prompt':'Show me how the stars of the Hyades cluster move relative to one another over time.','mission':'night-sky','site':'san-jose','timeMode':'live','minAltitude':20,'journalId':journal}, timeout=120)
    path = H.parents[1]/'.local'/f'bolt-hyades-{journal}.json'
    path.write_text(json.dumps(response),encoding='utf-8')
    r = response['result']; scene = r['scenario']; token = scene.get('playbackId')
    if r.get('validation',{}).get('valid') is not True or scene.get('id') != 'star_cluster' or not token or sky().get('activeScenario') != 'star_cluster' or window()!=win:
        raise RuntimeError('Hyades preparation not verified.')
    end, fov, inward, outward = pairs(scene)
    def cmd(action):
        return call('/api/celestial/scenario',{'token':token,'action':action})
    if cmd('play').get('playing') is not True:
        raise RuntimeError('Hyades playback did not start.')
    deadline = time.monotonic()+110
    intermediate = False
    while time.monotonic()<deadline:
        time.sleep(.7)
        s = cmd('status')
        if window()!=win or s.get('error'):
            raise RuntimeError(s.get('error') or 'Native window changed.')
        y = s.get('elapsedYears')
        if not intermediate and isinstance(y,(int,float)) and 0<y<190000:
            print(f'Intermediate playhead: {y:.0f} years.',flush=True)
            intermediate = True
        if s.get('playing') is False:
            n = native('main/status')
            if not intermediate or s.get('fraction')!=1 or y!=190000 or abs(n['time']['jday']-end['julianDay'])*86400>4 or n['time']['timerate']!=0 or abs(n['view']['fov']-fov)>0.03 or sky().get('activeScenario')!='star_cluster':
                raise RuntimeError('Playback stopped without a verified held Hyades endpoint.')
            print(json.dumps({'complete':True,'elapsedYears':y,'closer':inward,'farther':outward,'responsePath':str(path)},ensure_ascii=True),flush=True)
            return
    raise RuntimeError('Playback polling timed out; do not reset or retry automatically.')

if __name__=='__main__':
    try:
        if sys.argv[1:] not in ([],['--preflight']):
            raise RuntimeError('Invalid arguments.')
        main(bool(sys.argv[1:]))
    except Exception as exc:
        sys.exit(f'Stopped: {exc}')
