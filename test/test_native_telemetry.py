import unittest
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts/nemotron'))
from native_telemetry import NativeTelemetry, OwnershipLost, label_code, owned_script
from unittest.mock import Mock

class NativeTelemetryTests(unittest.TestCase):
    def test_native_layout_uses_viewport_and_profile_font(self):
        body = label_code('demoHud123', 13, ['Mars', 'UTC: 23:58:51'])
        self.assertIn('core.getScreenWidth()', body)
        self.assertIn('core.getScreenHeight()', body)
        self.assertIn(',true,13,', body)
        self.assertIn('LabelMgr.setLabelText', body)
    def test_escaped_text_is_not_executable(self):
        body = label_code('demoHud123', 13, ['";core.quit();\\'])
        self.assertIn(r'\";core.quit();\\', body)
        with self.assertRaises(ValueError): label_code('bad();', 13, ['Mars'])
    def test_failure_cleans_only_own_labels(self):
        writes = []
        with self.assertRaisesRegex(RuntimeError, 'flight failed'):
            with NativeTelemetry(writes.append, 13, confirmed=lambda _: len(writes) >= 2) as hud:
                hud.update(['Mars'], force=True)
                raise RuntimeError('flight failed')
        self.assertEqual(2, len(writes))
        self.assertIn('LabelMgr.deleteLabel(id)', writes[1])
        self.assertNotIn('deleteAllLabels', writes[1])
    def test_telemetry_failure_does_not_interrupt_playback(self):
        def failed(_): raise OSError('native telemetry refused')
        with NativeTelemetry(failed, 13, confirmed=lambda _: False) as hud:
            self.assertFalse(hud.update(['Sunrise'], force=True))
            self.assertFalse(hud.update(['Sunrise'], force=True))

    def test_wrong_peer_never_receives_auth(self):
        conn=Mock(); conn.sock.getsockname.return_value=('127.0.0.1', 55000)
        for listener, peer in (({99}, {42}), ({42}, {99})):
            with self.assertRaises(OwnershipLost):
                owned_script(8295, (42, 1, (7,)), lambda: (42, 1, (7,)), lambda port, client: listener if client is None else peer, lambda: self.fail('read credential for wrong peer'), 'label', lambda *a, **kw: conn)
            conn.request.assert_not_called()

    def test_busy_cleanup_retries_and_waits_for_execution_receipt(self):
        writes=[]
        def send(code):
            writes.append(code)
            if len(writes)==2: raise OSError('busy')
        with NativeTelemetry(send,13,confirmed=lambda key: len(writes)>=3) as hud:
            hud.update(['Mars'],force=True)
        self.assertEqual(len(writes),3)
        self.assertIn('core.output',writes[-1])
        self.assertIn('LabelMgr.getLabelShow',writes[-1])

    def test_ownership_loss_stops_cleanup_without_retry(self):
        writes=[]
        def send(code):
            writes.append(code)
            if len(writes)==2: raise OwnershipLost('changed')
        with NativeTelemetry(send,13,confirmed=lambda _:False) as hud:
            hud.update(['Mars'],force=True)
        self.assertEqual(len(writes),2)

if __name__ == '__main__': unittest.main()
