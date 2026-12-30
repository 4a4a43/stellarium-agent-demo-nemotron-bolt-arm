"""Optional, scoped on-screen telemetry in the native Windows renderer."""
import base64
import configparser
import ctypes
import http.client
import json
import re
import socket
import struct
import sys
import time
from urllib.parse import urlencode
from uuid import uuid4


class OwnershipLost(RuntimeError):
    pass


def tcp_owners(port, client_port=None):
    """Windows IPv4 owner-PID table: listener or matching server-side socket."""
    get_table = ctypes.windll.iphlpapi.GetExtendedTcpTable
    size = ctypes.c_uint32()
    table_class = 5  # TCP_TABLE_OWNER_PID_ALL
    if get_table(None, ctypes.byref(size), 0, socket.AF_INET, table_class, 0) != 122:
        raise OwnershipLost('Cannot inspect native TCP ownership')
    for _ in range(3):
        if not 4 <= size.value <= 16 * 1024 * 1024:
            raise OwnershipLost('Unexpected native TCP table size')
        buf = ctypes.create_string_buffer(size.value)
        result = get_table(buf, ctypes.byref(size), 0, socket.AF_INET, table_class, 0)
        if result == 0:
            break
        if result != 122:
            raise OwnershipLost('Cannot inspect native TCP ownership')
    else:
        raise OwnershipLost('Native TCP ownership table did not settle')
    rows = struct.unpack_from('=I', buf)[0]
    if 4 + 24 * rows > len(buf):
        raise OwnershipLost('Invalid native TCP owner table')
    owners = set()
    for i in range(rows):
        state, local, local_port, remote, remote_port, pid = struct.unpack_from('=6I', buf, 4 + 24*i)
        if socket.ntohs(local_port & 65535) != port:
            continue
        addr = socket.inet_ntoa(struct.pack('=I', local))
        if client_port is None:
            match = state == 2 and addr in ('0.0.0.0', '127.0.0.1')
        else:
            match = (state == 5 and addr == '127.0.0.1'
                     and socket.inet_ntoa(struct.pack('=I', remote)) == '127.0.0.1'
                     and socket.ntohs(remote_port & 65535) == client_port)
        if match:
            owners.add(pid)
    return owners


def owned_script(port, baseline, window, owners, credential, code, connect=http.client.HTTPConnection):
    pid = baseline[0]
    if port not in (8295, 8296) or window() != baseline or owners(port, None) != {pid}:
        raise OwnershipLost('Expected native renderer does not own the listener')
    conn = connect('127.0.0.1', port, timeout=1)
    try:
        # Prove who accepted this exact connection before sending any headers.
        conn.connect()
        conn.auto_open = False  # Never write credentials on an implicit reconnect.
        client_port = conn.sock.getsockname()[1]
        if window() != baseline or owners(port, client_port) != {pid}:
            raise OwnershipLost('Native authenticated peer changed')
        password = credential()
        if not password:
            raise ValueError('Missing native renderer credential')
        auth = 'Basic ' + base64.b64encode((':' + password).encode()).decode()
        conn.request('POST', '/api/scripts/direct?' + urlencode({'code': code}),
                     headers={'Authorization': auth, 'Connection':'close'})
        with conn.getresponse() as response:
            if response.status != 200 or response.read(32).strip() != b'ok':
                raise RuntimeError('Native label command not acknowledged')
    finally:
        conn.close()


def output_has_receipt(path, key, prefix='HUD_REMOVED_'):
    try:
        with path.open('rb') as log:
            log.seek(max(0, log.seek(0, 2) - 8192))
            return (prefix + key).encode('ascii') in log.read(8192).splitlines()
    except OSError:
        return False


def label_code(key, font, lines, ttl_ms=180000):
    if not re.fullmatch(r'[A-Za-z][A-Za-z0-9]{0,64}', key):
        raise ValueError('Invalid telemetry group identifier')
    if not 8 <= font <= 32 or not 1 <= len(lines) <= 3 or any(len(s) > 58 or '\n' in s for s in lines):
        raise ValueError('Invalid native label font or text')
    rows = [json.dumps(s) for s in lines]
    create = ','.join(
        f'LabelMgr.labelScreen({s},Math.max(8,core.getScreenWidth()-{font*24+20}),'
        f'Math.max(8,core.getScreenHeight()-{max(38,2*font+12)}-{(font+5)*(len(rows)-i)}),'
        f'true,{font},"#fff1ae",false,{int(ttl_ms)})' for i, s in enumerate(rows))
    update = ''.join(f'LabelMgr.setLabelText({key}[{i}],{s});' for i, s in enumerate(rows))
    return f'if(typeof {key}==="undefined"){{var {key}=[{create}];}}else{{{update}}}'


class NativeTelemetry:
    def __init__(self, send, font=13, *, confirmed):
        self.send, self.font, self.confirmed = send, font, confirmed
        self.key = 'demoHud' + uuid4().hex
        self.attempted = self.disabled = False
        self.next_update = 0
        self.keep_on_exit = False
        self.ttl_ms = 180000
        self.retain_mars_arrival = lambda _: False

    @classmethod
    def from_renderer(cls, runtime, window, baseline):
        config = configparser.ConfigParser(strict=False, interpolation=None)
        def send(code):
            owned_script(port, baseline, window, tcp_owners,
                         lambda: (runtime/'password.txt').read_text(encoding='utf-8').strip(), code)
        try:
            config.read(runtime/'profile/config.ini', encoding='utf-8')
            port = config.getint('RemoteControl', 'port')
            return cls(send, config.getint('gui', 'gui_font_size', fallback=13),
                       confirmed=lambda key: output_has_receipt(runtime/'profile/output.txt', key))
        except (OSError, ValueError, configparser.Error):
            print('Native telemetry unavailable; continuing without labels.', file=sys.stderr, flush=True)
            hud = cls(send, confirmed=lambda _: False)
            hud.disabled = True
            return hud

    def __enter__(self):
        return self

    def update(self, lines, force=False, receipt=False):
        now = time.monotonic()
        if self.disabled or not force and now < self.next_update:
            return False
        self.next_update = now + .9
        try:
            code = label_code(self.key, self.font, lines() if callable(lines) else lines, self.ttl_ms)
            if receipt:
                code += (f'if({self.key}.length===3 && {self.key}.every(function(id){{return LabelMgr.getLabelShow(id);}}))'
                         f'{{core.output("HUD_ARRIVAL_{self.key}");}}')
            self.attempted = True
            self.send(code)
        except (OSError, ValueError, RuntimeError, http.client.HTTPException, configparser.Error):
            self.disabled = True
            print('Native telemetry unavailable; continuing without labels.', file=sys.stderr, flush=True)
            return False
        return True

    def __exit__(self, exc_type, *_):
        if exc_type is not None or not self.keep_on_exit:
            self.cleanup()

    def cleanup(self):
        if not self.attempted:
            return
        key = self.key
        code = (f'if(typeof {key}!=="undefined"){{{key}.forEach(function(id){{LabelMgr.deleteLabel(id);}});'
                f'if({key}.some(function(id){{return LabelMgr.getLabelShow(id);}})){{throw Error("HUD still visible");}}'
                f'{key}=undefined;}}core.output("HUD_REMOVED_{key}");')
        for _ in range(3):
            try:
                if self.confirmed(key):
                    print('Native telemetry cleanup verified.', flush=True)
                    return
                self.send(code)
            except OwnershipLost:
                break
            except (OSError, ValueError, RuntimeError, http.client.HTTPException, configparser.Error):
                time.sleep(.15)
                continue
            for _ in range(5):
                if self.confirmed(key):
                    print('Native telemetry cleanup verified.', flush=True)
                    return
                time.sleep(.05)
        if not self.confirmed(key):
            print('Native telemetry cleanup not verified; labels will expire.', file=sys.stderr, flush=True)
