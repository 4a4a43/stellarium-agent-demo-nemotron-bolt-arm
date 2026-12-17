"""Local operator helper for the existing native Stellarium Agent renderer."""
import json
import os
from pathlib import Path
import sys
import time
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from uuid import uuid4

BASE = 'http://127.0.0.1:3217'

def call(route, body=None, timeout=12):
    req = Request(BASE + route, data=None if body is None else json.dumps(body).encode(), headers={'Content-Type':'application/json'})
    try:
        with urlopen(req, timeout=timeout) as response:
            data = json.load(response)
    except HTTPError as exc:
        raise RuntimeError(f'{route}: HTTP {exc.code} {exc.read(400).decode(errors="replace")}') from None
    if isinstance(data, dict) and data.get('error'):
        raise RuntimeError(f'{route}: {data["error"]}')
    return data

def sky():
    state = call('/api/celestial/status')
    if not state.get('connected'):
        raise RuntimeError('Native renderer is not connected.')
    return state

def run(preflight):
    state = sky()
    active = state.get('activeScenario')
    print(f'Connected; activeScenario={active!r}; clockMode={state.get("clockMode")!r}', flush=True)
    if active not in (None, 'reveal', 'future-sky'):
        raise RuntimeError('Another experiment owns the sky; no changes made.')
    if not active and not state['native']['time'].get('isTimeNow'):
        raise RuntimeError('No recognized scenario but native clock is not live; no changes made.')
    if preflight:
        return
    if active:
        if call('/api/celestial/handoff', {}).get('released') is not True or sky().get('activeScenario') is not None:
            raise RuntimeError('Handoff was not verified.')
    journal = str(uuid4())
    print(f'Preparing future-sky; journal={journal}', flush=True)
    response = call('/api/run', {'demo':'celestial','scenario':'future-sky','prompt':'Take me 190,000 years into the future and show me how the constellations change.','mission':'night-sky','site':'san-jose','timeMode':'live','minAltitude':20,'journalId':journal}, timeout=120)
    (Path(__file__).resolve().parents[2] / '.local' / f'bolt-future-sky-{journal}.json').write_text(json.dumps(response), encoding='utf-8')
    result = response['result']
    scenario = result['scenario']
    token = scenario.get('playbackId')
    if result.get('validation', {}).get('valid') is not True or scenario.get('id') != 'future-sky' or not isinstance(token, str) or not token or sky().get('activeScenario') != 'future-sky':
        raise RuntimeError('Future-sky preparation or playback ID was not verified. No playback command sent.')
    route = '/api/celestial/scenario'
    play = call(route, {'token': token, 'action':'play'})
    if play.get('playing') is not True:
        raise RuntimeError('Playback did not start.')
    print('Playback started.', flush=True)
    deadline = time.monotonic() + 90
    intermediate = False
    while time.monotonic() < deadline:
        time.sleep(0.8)
        sample = call(route, {'token':token, 'action':'status'})
        years = sample.get('elapsedYears')
        if not intermediate and isinstance(years, (int, float)) and 0 < years < 190000:
            intermediate = True
            print(f'Observed intermediate playhead: {years:.0f} years.', flush=True)
        if sample.get('playing') is False:
            if sample.get('fraction') != 1 or years != 190000 or not intermediate or sky().get('activeScenario') != 'future-sky':
                raise RuntimeError('Playback stopped without all completion checks passing.')
            print('Verified: fraction=1, elapsedYears=190000, playing=false; future-sky remains active.', flush=True)
            return
    raise RuntimeError('Timed out verifying playback; do not retry automatically or reset.')

if __name__ == '__main__':
    if sys.argv[1:] not in ([], ['--preflight']):
        sys.exit('Usage: bolt-experiment-2.py [--preflight]')
    try:
        run(sys.argv[1:] == ['--preflight'])
    except Exception as exc:
        sys.exit(f'Stopped: {exc}')
