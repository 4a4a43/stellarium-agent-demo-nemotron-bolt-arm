"""Return the connected demo to live Earth without restarting the renderer."""
import json
import runpy
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent


def reset(call, sky, window):
    def identity():
        pid, generation, bounds = window()
        return pid, generation, bounds[0]

    before = identity()
    sky()
    if call('/api/celestial/handoff', {}, timeout=25).get('released') is not True:
        raise RuntimeError('The outgoing scene did not hand off.')
    if (HERE.parents[1] / '.local/stellarium/mars-in-place-recovery.ini').exists():
        raise RuntimeError('Mars handoff still needs attention. Reset was not sent.')
    if identity() != before:
        raise RuntimeError('The native window changed during handoff; reset was not sent.')
    acknowledged = False
    try:
        result = call('/api/celestial/home', {}, timeout=20)
        acknowledged = (isinstance(result, dict)
                        and result.get('pose') == {'azimuthDeg': 180, 'altitudeDeg': 12, 'fov': 70}
                        and result.get('mode') == 'live')
    except (OSError, json.JSONDecodeError):
        # Transport failures and empty or unreadable responses are ambiguous.
        # Read back the state without repeating Home or inferring camera/overlay
        # changes from a pre-existing live Earth state.
        pass
    deadline = time.monotonic() + 15
    while time.monotonic() < deadline:
        state = sky()
        n = state['native']
        if identity() != before:
            raise RuntimeError('The native window changed during reset.')
        if (state['activeScenario'] is None and state['clockMode'] == 'live'
                and n['location']['planet'] == 'Earth' and n['time']['isTimeNow']
                and n['fov'] == 70):
            if not acknowledged:
                raise RuntimeError('Live Earth was observed, but Home camera and display changes were not confirmed. No retry was sent.')
            return
        time.sleep(.35)
    raise RuntimeError('Live Earth at 70 degrees did not verify after reset.')


if __name__ == '__main__':
    if len(sys.argv) != 1:
        sys.exit('Reset takes no arguments.')
    try:
        a = runpy.run_path(str(HERE / 'bolt-experiment-3-play.py'))
        reset(a['call'], a['sky'], a['window'])
        print('Verified same-window live Earth at 70 degrees; no active experiment.')
    except Exception as exc:
        sys.exit(f'Stopped: {exc}')
