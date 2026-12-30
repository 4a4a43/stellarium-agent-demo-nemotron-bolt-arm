import json
import pathlib
import runpy
import sys
import unittest
from unittest.mock import Mock, patch

SCRIPTS = pathlib.Path(__file__).resolve().parents[1] / 'scripts/nemotron'
sys.path.insert(0, str(SCRIPTS))
from native_telemetry import NativeTelemetry

class ArrivalHud(unittest.TestCase):
    def test_verified_intercept_writes_final_date_and_duration_and_defers_delete(self):
        play = runpy.run_path(str(SCRIPTS / 'bolt-experiment-3-play.py'))['play']
        g = play.__globals__
        baseline = (42, 123, (1, 2, 3, 4, 5))
        stamp = '2027-09-16T23:58:51.650Z'
        route = {'arrivalUtc': '2027-09-16T23:58:50.817Z', 'days': 259}
        sent = []
        retain = Mock(return_value=True)
        hud = NativeTelemetry(sent.append, confirmed=lambda _: False)
        hud.retain_mars_arrival = retain
        mission = [{}, {}, {'cinematic': {'phase': 'cruise'}, 'fraction': .5},
                   {'cinematic': {'phase': 'arrival'}, 'fraction': 1, 'playing': False}]
        with patch.dict(g, dict(window=lambda: baseline, check_grid=lambda: None,
                sky=lambda: {'native': {'time': {'utc': stamp}}}, call=Mock(side_effect=mission),
                native=lambda path: {'time': {'timerate': 0, 'utc': stamp}} if path == 'main/status' else {'name': 'Mars'})), patch('time.sleep'):
            with hud:
                play({}, route, baseline, hud)
        retain.assert_called_once_with(['NEXT STOP: MARS | INTERCEPT', 'Intercept UTC: 2027-09-16 23:58:50', 'Flight: 259 days | Remaining: 0 days'])
        self.assertFalse(any('deleteLabel' in cmd for cmd in sent))

    def test_watcher_cleans_only_its_label_group_after_handoff(self):
        watcher = runpy.run_path(str(SCRIPTS / 'bolt-experiment-3-play.py'))['arrival_cleanup']
        baseline = (42, 123, (1, 2, 3, 4, 5))
        key = 'demoHud' + 'a' * 32
        hud = Mock(disabled=False)
        payload = json.dumps([key, baseline, [4, 5, 6]])
        with patch.dict(watcher.__globals__, dict(window=lambda: baseline, lease_stamp=lambda: None)), patch.object(NativeTelemetry, 'from_renderer', return_value=hud):
            watcher(payload)
        self.assertEqual(hud.key, key)
        self.assertTrue(hud.attempted)
        hud.cleanup.assert_called_once()

    def test_watcher_leaves_replacement_renderer_alone(self):
        watcher = runpy.run_path(str(SCRIPTS / 'bolt-experiment-3-play.py'))['arrival_cleanup']
        payload = json.dumps(['demoHud' + 'a' * 32, [42, 123, [1, 2, 3, 4, 5]], [4, 5, 6]])
        with patch.dict(watcher.__globals__, dict(window=lambda: (43, 124, (1,)), lease_stamp=lambda: None)), patch.object(NativeTelemetry, 'from_renderer') as create:
            watcher(payload)
        create.assert_not_called()

if __name__ == '__main__':
    unittest.main()
