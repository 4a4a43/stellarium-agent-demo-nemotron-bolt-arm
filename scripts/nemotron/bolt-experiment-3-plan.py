"""Phase one only: validated Mars planning, never native mission start."""
import argparse
import json
from pathlib import Path
import runpy
import sys
from urllib.request import urlopen
from uuid import uuid4

HERE = Path(__file__).resolve().parent
DEV = HERE.parents[1]
common = runpy.run_path(str(HERE / 'bolt-experiment-2.py'))
call, sky = common['call'], common['sky']
TAG = 'nvidia-bolt-e4b-gguf-exp:q4-k-m'
DIGEST = 'ad05ee19aa07e4401f4be6d2e95f0366aad1414cfccabbb2587df6c0895173e3'

def main(preflight):
    state = sky()
    active = state.get('activeScenario')
    if active not in (None, 'future-sky'):
        raise RuntimeError(f'Unexpected active scenario: {active!r}. No changes made.')
    for p in [DEV / '.local/stellarium/mars-in-place-recovery.ini', HERE / 'mars-cinematic-recovery.ini']:
        if p.exists():
            raise RuntimeError(f'Unresolved Mars recovery marker: {p}. No changes made.')
    if active is None and (state.get('clockMode') != 'live' or not state['native']['time'].get('isTimeNow')):
        raise RuntimeError('No recognized scene but native clock is not live. No changes made.')
    with urlopen('http://127.0.0.1:11434/api/tags', timeout=5) as response:
        models = json.load(response)['models']
    if not any(m.get('name') == TAG and m.get('digest') == DIGEST for m in models):
        raise RuntimeError('Exact local Mars planner checkpoint not found. No changes made.')
    print(json.dumps({'connected': True, 'activeScenario': active, 'clockMode':state.get('clockMode'), 'verifiedModelTag': TAG}), flush=True)
    if preflight:
        return
    if active == 'future-sky' and call('/api/celestial/handoff', {}).get('released') is not True:
        raise RuntimeError('Big Dipper handoff failed.')
    idle = sky()
    if idle.get('activeScenario') is not None or idle.get('clockMode') != 'live' or not idle['native']['time'].get('isTimeNow') or idle['native']['location'].get('planet') != 'Earth':
        raise RuntimeError('Handoff did not verify idle live Earth. Route request not sent.')
    journal = str(uuid4())
    print(f'Planning only; journal={journal}', flush=True)
    response = call('/api/run', {'demo':'celestial','mission':'night-sky','site':'san-jose','timeMode':'live','minAltitude':20,'journalId':journal,'prompt':'Find how soon we could leave Earth on a modeled flight path to Mars after today. Show the earliest sampled departure with a checked intercept and animate the journey. Explain why we must aim for where Mars will be when we arrive.'}, timeout=135)
    path = DEV / '.local' / f'bolt-mars-plan-{journal}.json'
    path.write_text(json.dumps(response), encoding='utf-8')
    result = response.get('result') or {}
    route = result.get('route') or {}
    if result.get('mission') != 'mars-transfer' or (result.get('validation') or {}).get('valid') is not True or not result.get('nativeMissionId') or route.get('objective') != 'earliest-validated-day-v1':
        raise RuntimeError(f'Route, validation, or mission ID missing. Inspect saved response at {path}.')
    print(json.dumps({'routeValidated':True,'departureUtc':route['departureUtc'],'waitHours':round(route['waitSeconds']/3600, 1),'interceptUtc':route['arrivalUtc'],'flightDays':route['days'],'responsePath':str(path),'playbackStarted':False}), flush=True)

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--preflight', action='store_true')
    try:
        main(parser.parse_args().preflight)
    except Exception as error:
        sys.exit(f'Stopped: {error}')
