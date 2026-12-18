"""Play only the already validated mission, on the owned native renderer."""
import argparse, base64, ctypes, json, runpy, sys, time
from ctypes import wintypes as w
from datetime import datetime
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

NATIVE_HTTP = build_opener(ProxyHandler({}), NoRedirect())
from uuid import uuid4

HERE = Path(__file__).resolve().parent
RT = HERE.parents[1] / '.local/stellarium'
common = runpy.run_path(str(HERE / 'bolt-experiment-2.py'))
call, sky = common['call'], common['sky']

def window():
    meta = json.loads((RT/'process.json').read_text(encoding='utf-8'))
    pid = meta['pid']
    u = ctypes.windll.user32
    wins = []
    cb_type = ctypes.WINFUNCTYPE(w.BOOL, w.HWND, w.LPARAM)
    @cb_type
    def visit(h, unused):
        owner = w.DWORD()
        u.GetWindowThreadProcessId(h, ctypes.byref(owner))
        title = ctypes.create_unicode_buffer(256)
        if owner.value == pid and u.IsWindowVisible(h) and u.GetWindowTextW(h, title, 256) and 'stellarium' in title.value.lower():
            r = w.RECT()
            if u.GetWindowRect(h, ctypes.byref(r)):
                wins.append((h, r.left, r.top, r.right, r.bottom))
        return True
    u.EnumWindows(visit, 0)
    if len(wins) != 1:
        raise RuntimeError('Cannot identify one visible owned Stellarium window.')
    return (pid, meta['startedAt'], wins[0])

def native(path):
    secret = (RT/'password.txt').read_text(encoding='utf-8').strip()
    cfg = (RT/'profile/config.ini').read_text(encoding='utf-8').split('[RemoteControl]')[-1].split('[')[0]
    port = int(next(line.split('=',1)[1] for line in cfg.splitlines() if line.split('=',1)[0].strip() == 'port'))
    req = Request(f'http://127.0.0.1:{port}/api/{path}', headers={'Authorization':'Basic '+base64.b64encode((':'+secret).encode()).decode()})
    with NATIVE_HTTP.open(req, timeout=5) as response:
        return json.load(response)

def check_grid():
    if native('stelproperty/list')['GridLinesMgr.galacticGridDisplayed']['value'] is not False:
        raise RuntimeError('Galactic grid is not off.')

def main(args):
    data = json.loads(Path(args.response).read_text(encoding='utf-8'))['result']
    if data.get('mission') != 'mars-transfer' or data.get('validation', {}).get('valid') is not True:
        raise RuntimeError('Saved Mars route is not validated.')
    route = data['route']
    owner = {'missionId':data['nativeMissionId'], 'requestId':str(uuid4())}
    for p in (RT/'mars-in-place-recovery.ini', HERE/'mars-cinematic-recovery.ini'):
        if p.exists():
            raise RuntimeError(f'Outstanding Mars recovery marker: {p}.')
    s = sky()
    if s.get('activeScenario') is not None or s.get('clockMode') != 'live' or not s['native']['time'].get('isTimeNow') or s['native']['location'].get('planet') != 'Earth':
        raise RuntimeError('Expected idle live Earth on the owned renderer.')
    baseline = window()
    check_grid()
    print(f'Idle native Earth, galactic grid off, window={baseline}.', flush=True)
    if args.preflight:
        return
    from native_telemetry import NativeTelemetry
    with NativeTelemetry.from_renderer(RT, window, baseline) as hud:
        play(owner, route, baseline, hud)

def play(owner, route, baseline, hud):
    prefix = '/api/celestial/mars-native/'
    call(prefix+'start', {**owner,'presentation':'in-place'}, timeout=60)
    call(prefix+'control', {**owner,'action':'tour'}, timeout=30)
    last, cruise = None, False
    names = {'earth':'EARTH', 'pullback':'EARTH DEPARTURE', 'reframe':'DEPARTURE',
             'cruise':'CRUISE', 'mars-center':'MARS IN SIGHT', 'approach':'APPROACH', 'arrival':'INTERCEPT'}
    utc = lambda value: datetime.fromisoformat(value.replace('Z','+00:00'))
    intercept = utc(route['arrivalUtc'])
    def lines(phase):
        stamp = sky()['native']['time']['utc']
        remaining = max(0, (intercept-utc(stamp)).total_seconds()) / 86400
        detail = (f'Time to intercept: {remaining:.1f} days' if phase in ('cruise','mars-center','approach')
                  else f'Modeled flight: {route["days"]} days')
        return [f'NEXT STOP: MARS | {names[phase]}', f'Simulated UTC: {stamp[:19].replace("T", " ")}', detail]
    deadline = time.monotonic()+120
    while time.monotonic()<deadline:
        if window() != baseline:
            raise RuntimeError('Owned window identity or bounds changed; report before trying any other action.')
        s = call(prefix+'status?'+urlencode(owner))
        phase = s.get('cinematic',{}).get('phase')
        if s.get('error') or s.get('closed'):
            raise RuntimeError(f'Mars stopped: {s.get("error") or phase}')
        changed = phase != last
        if changed:
            print(f'Phase: {phase}; fraction: {s.get("fraction")}', flush=True)
            last = phase
            check_grid()
        if phase in names and phase != 'arrival':
            hud.update(lambda: lines(phase), force=changed)
        if phase == 'cruise' and 0 < s.get('fraction', 0) < 1:
            cruise = True
        if phase == 'arrival' and s.get('fraction') == 1 and s.get('playing') is False:
            t = native('main/status')['time']
            utc = lambda value: datetime.fromisoformat(value.replace('Z','+00:00'))
            if not cruise or t['timerate'] != 0 or abs((utc(t['utc'])-utc(route['arrivalUtc'])).total_seconds()) > 5:
                raise RuntimeError('Arrival telemetry did not match the saved route and held native clock.')
            check_grid()
            o = native('objects/info?format=json')
            if 'Mars' not in (o.get('name'),o.get('localized-name'),o.get('english-name')):
                raise RuntimeError('Arrival telemetry complete but native selection did not confirm Mars.')
            print(f'Arrival held: {t["utc"]}; Mars selected; grid off; same window. Fresh visual frame not verified.', flush=True)
            return
        time.sleep(0.65)
    raise RuntimeError('Timed out polling the in-place tour; do not retry or reset automatically.')

if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('response')
    p.add_argument('--preflight',action='store_true')
    try:
        main(p.parse_args())
    except Exception as exc:
        sys.exit(f'Stopped: {exc}')
