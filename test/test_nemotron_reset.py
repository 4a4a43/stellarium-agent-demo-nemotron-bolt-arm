import json
import pathlib
import runpy
import unittest
from unittest.mock import Mock

reset = runpy.run_path(str(pathlib.Path(__file__).resolve().parents[1] / 'scripts/nemotron/bolt-reset-view.py'))['reset']

class Reset(unittest.TestCase):
    def test_home_timeout_uses_readback_without_repeating_home(self):
        live = {'activeScenario': None, 'clockMode': 'live', 'native': {'location': {'planet': 'Earth'}, 'time': {'isTimeNow': True}, 'fov': 70}}
        call = Mock(side_effect=[{'released': True}, TimeoutError('Home acknowledgement lost')])
        with self.assertRaisesRegex(RuntimeError, 'camera and display changes were not confirmed'):
            reset(call, Mock(return_value=live), lambda: (12, 34, (56, 0, 0, 100, 100)))
        self.assertEqual([c.args[0] for c in call.call_args_list], ['/api/celestial/handoff', '/api/celestial/home'])

    def test_empty_success_response_reads_back_without_repeating_home(self):
        live = {'activeScenario': None, 'clockMode': 'live', 'native': {'location': {'planet': 'Earth'}, 'time': {'isTimeNow': True}, 'fov': 70}}
        sky = Mock(return_value=live)
        call = Mock(side_effect=[{'released': True}, json.JSONDecodeError('Empty HTTP 2xx', '', 0)])
        with self.assertRaisesRegex(RuntimeError, 'camera and display changes were not confirmed'):
            reset(call, sky, lambda: (12, 34, (56,)))
        self.assertEqual(sky.call_count, 2)
        self.assertEqual([c.args[0] for c in call.call_args_list], ['/api/celestial/handoff', '/api/celestial/home'])

    def test_explicit_home_rejection_does_not_accept_baseline(self):
        sky = Mock()
        call = Mock(side_effect=[{'released': True}, RuntimeError('Home: HTTP 409')])
        with self.assertRaisesRegex(RuntimeError, 'HTTP 409'):
            reset(call, sky, lambda: (12, 34, (56, 0, 0, 100, 100)))
        sky.assert_called_once()

    def test_no_home_if_renderer_changed_during_handoff(self):
        call = Mock(return_value={'released': True})
        window = Mock(side_effect=[(12, 34, (56,)), (12, 35, (57,))])
        with self.assertRaisesRegex(RuntimeError, 'changed during handoff'):
            reset(call, Mock(), window)
        call.assert_called_once()

    def test_acknowledged_home_and_live_native_readback_pass(self):
        state = {'activeScenario': None, 'clockMode': 'live', 'native': {'location': {'planet': 'Earth'}, 'time': {'isTimeNow': True}, 'fov': 70}}
        call = Mock(side_effect=[{'released': True}, {'mode': 'live', 'pose': {'azimuthDeg': 180, 'altitudeDeg': 12, 'fov': 70}}])
        reset(call, Mock(return_value=state), lambda: (12, 34, (56,)))
        self.assertEqual(call.call_count, 2)

    def test_no_home_if_handoff_failed(self):
        call = Mock(return_value={'released': False})
        with self.assertRaisesRegex(RuntimeError, 'did not hand off'):
            reset(call, Mock(), lambda: (12, 34, (56, 0, 0, 100, 100)))
        self.assertEqual(call.call_count, 1)

if __name__ == '__main__':
    unittest.main()
