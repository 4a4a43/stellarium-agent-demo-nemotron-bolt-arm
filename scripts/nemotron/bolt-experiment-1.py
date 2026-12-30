"""Run Reveal on the connected native demo; leave the verified result on screen."""
import json
from pathlib import Path
import runpy
import sys
from uuid import uuid4

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
common = runpy.run_path(str(HERE / 'bolt-experiment-2.py'))
call, sky = common['call'], common['sky']


def main():
    if (ROOT / '.local/stellarium/mars-in-place-recovery.ini').exists():
        raise RuntimeError('Finish the Mars handoff first.')
    state = sky()
    native = state['native']
    if (state.get('activeScenario') is not None or native['location']['planet'] != 'Earth'
            or not native['time'].get('isTimeNow')):
        raise RuntimeError('Reveal needs an idle live Earth view. No changes made.')
    journal = str(uuid4())
    response = call('/api/run', dict(demo='celestial', scenario='reveal',
        prompt='Reveal the universe around us: hide the atmosphere, show the orange galactic grid with the ground still visible, then remove the ground.',
        mission='night-sky', site='san-jose', timeMode='live', minAltitude=20,
        journalId=journal), timeout=120)
    final = sky()
    if response.get('result', {}).get('validation', {}).get('valid') is not True or final.get('activeScenario') != 'reveal':
        raise RuntimeError('Reveal did not verify. Do not retry automatically.')
    print(json.dumps({'verified': True, 'scenario': 'reveal', 'journal': journal,
        'liveClock': final['native']['time'].get('isTimeNow')}), flush=True)


if __name__ == '__main__':
    if len(sys.argv) != 1:
        sys.exit('Reveal takes no arguments.')
    try:
        main()
    except Exception as exc:
        sys.exit(f'Stopped: {exc}')
