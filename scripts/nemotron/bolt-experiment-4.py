"""Run the Sunrise preset against the existing native renderer; no reset or handoff."""
import json, math, runpy, sys, time
from pathlib import Path
from uuid import uuid4
H = Path(__file__).resolve().parent
common = runpy.run_path(str(H/'bolt-experiment-2.py'))
mars = runpy.run_path(str(H/'bolt-experiment-3-play.py'))
call, sky = common['call'], common['sky']
native, window, rt = mars['native'], mars['window'], mars['RT']

def check_start():
    s = sky()
    if s.get('activeScenario') is not None or s.get('clockMode') != 'live' or not s['native']['time'].get('isTimeNow') or s['native']['location']['planet'] != 'Earth':
        raise RuntimeError('Expected idle live Earth; no changes made.')
    if any(p.exists() for p in (rt/'mars-in-place-recovery.ini', H/'mars-cinematic-recovery.ini')):
        raise RuntimeError('Mars recovery marker exists; no changes made.')
    return window()

def pose():
    s = native('main/status')
    p = native('stelproperty/list')
    v = native('main/view?coord=altAz&ref=off')['altAz']
    v = json.loads(v) if isinstance(v, str) else v
    loc = s['location']
    return (tuple(loc[k] for k in ('planet','name','latitude','longitude','altitude')), tuple(v), s['view']['fov'], p['StelMovementMgr.equatorialMount']['value'], p['StelMovementMgr.tracking']['value'], s['time']['jday'])

def main(preflight):
    win = check_start()
    print(f'Idle live Earth; same owned renderer baseline {win}.', flush=True)
    if preflight:
        print('Read-only horizontal camera probe:', pose()[:5], flush=True)
        return
    journal = str(uuid4())
    print('Preparing sunrise-year; journal='+journal, flush=True)
    response = call('/api/run', {'demo':'celestial','scenario':'sunrise-year','prompt':'Show me how the sunrise position changes over the next year, starting today.','mission':'night-sky','site':'san-jose','timeMode':'live','minAltitude':20,'journalId':journal}, timeout=120)
    path = H.parents[1]/'.local'/f'bolt-sunrise-{journal}.json'
    path.write_text(json.dumps(response),encoding='utf-8')
    r = response['result']; sc = r['scenario']
    if not r.get('validation',{}).get('valid') or sc.get('id') != 'sunrise-year' or not sc.get('playbackId') or sky().get('activeScenario') != 'sunrise-year':
        raise RuntimeError('Sunrise preset preparation not verified.')
    token = sc['playbackId']; samples = sc['sunriseYear']['samples']
    if len(samples)<3 or not all(math.isfinite(x['azimuthDeg']) for x in samples):
        raise RuntimeError('Sunrise measurements missing or invalid.')
    baseline = pose()
    if baseline[0][0] != 'Earth' or baseline[3] is not False or baseline[4] is not False:
        raise RuntimeError('Expected fixed Earth observer, horizontal mount, and tracking off.')
    from native_telemetry import NativeTelemetry
    with NativeTelemetry.from_renderer(rt, window, win) as hud:
        play(token,samples,baseline,win,path,hud)

def play(token,samples,baseline,win,path,hud):
    endpoint = '/api/celestial/scenario'
    if call(endpoint,{'token':token,'action':'play'}).get('playing') is not True:
        raise RuntimeError('Sunrise playback did not start.')
    deadline = time.monotonic()+100
    progress = False
    while time.monotonic()<deadline:
        time.sleep(.6)
        s = call(endpoint,{'token':token,'action':'status'})
        now = pose()
        if window()!=win or now[0]!=baseline[0] or now[3:5]!=baseline[3:5] or abs(now[2]-baseline[2])>0.02 or math.dist(now[1],baseline[1])>0.001:
            raise RuntimeError('Window, observer, or camera changed during playback.')
        if s.get('error'):
            raise RuntimeError(str(s['error']))
        f = s.get('fraction',0)
        if s.get('playing') and isinstance(s.get('day'), (int,float)) and math.isfinite(s.get('azimuthDeg',math.nan)):
            bearing = s['azimuthDeg']
            seen = [v['azimuthDeg'] for v in samples if v['day'] <= s['day']] + [bearing]
            hud.update([f'SUNRISE | SAN JOSE | {s["date"]}', f'Bearing: {bearing:.1f}° from north',
                        f'Seen range: {min(seen):.1f}° to {max(seen):.1f}°'])
        if 0<f<1 and not progress:
            print(f'Intermediate progress: {f:.1%}',flush=True)
            progress=True
        if s.get('playing') is False:
            if f!=1 or not progress or abs(now[5]-samples[-1]['julianDay'])*86400>4 or sky().get('activeScenario')!='sunrise-year':
                raise RuntimeError('Playback stopped without a verified anniversary endpoint.')
            north=min(samples,key=lambda x:x['azimuthDeg']); south=max(samples,key=lambda x:x['azimuthDeg'])
            print(json.dumps({'complete':True,'site':baseline[0][1],'startDate':samples[0]['date'],'anniversary':samples[-1]['date'],'north':{'date':north['date'],'azimuthDeg':north['azimuthDeg']},'south':{'date':south['date'],'azimuthDeg':south['azimuthDeg']},'sweepDeg':south['azimuthDeg']-north['azimuthDeg'],'sampleCount':len(samples),'responsePath':str(path)}),flush=True)
            return
    raise RuntimeError('Playback timed out; do not reset or retry automatically.')

if __name__=='__main__':
    try:
        if sys.argv[1:] not in ([],['--preflight']): raise RuntimeError('Invalid arguments.')
        main(bool(sys.argv[1:]))
    except Exception as exc:
        sys.exit(f'Stopped: {exc}')
