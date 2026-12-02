# SPDX-License-Identifier: MIT
import json
import os
import re
import socket
import subprocess
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path


ROOT = Path('/opt/switch-controller')
SOCKET = '/run/pcble2gamepad/0/pro.sock'
CENTER = [2159, 1916, 2070, 2013]
RECORD_INTERVAL = 28
CAPTURE_HOLD = 1.2
USBIPD = '/mnt/c/Program Files/usbipd-win/usbipd.exe'
BLUEZ_OVERRIDE = Path('/run/systemd/system/bluetooth.service.d/90-pcble2gamepad-pro-poc.conf')
HATS = {0: 2, 2: 4, 4: 1, 6: 8, 15: 0}
LEFT_Y = {0: 3499, 128: 1916, 255: 451}


def request(method, **fields):
    with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as connection:
        connection.settimeout(.65)
        connection.connect(SOCKET)
        connection.sendall((json.dumps(dict(version=1, method=method, **fields)) + '\n').encode())
        with connection.makefile('rb') as response:
            reply = json.loads(response.readline())
    if not reply['ok']:
        raise ValueError(reply.get('error', '手柄拒绝了命令。'))
    return reply['result']


def ready(state):
    return state['state'] == 'connected' and state['initialized'] and not state['simulated']


def discoverable():
    properties = subprocess.check_output(
        ['busctl', 'get-property', 'org.bluez', '/org/bluez/hci0',
         'org.bluez.Adapter1', 'Discoverable', 'Pairable'],
        text=True, timeout=1)
    return properties.splitlines() == ['b true', 'b true']


def restore_interrupted_session():
    if not BLUEZ_OVERRIDE.exists():
        return
    pattern = r'(^|/)(run-classic[.]sh|pcble2gamepad-controller-backend) hci0( |$)'
    lookup = subprocess.run(['pgrep', '-f', pattern], stdout=subprocess.DEVNULL, timeout=2)
    if lookup.returncode != 1:
        raise ValueError('蓝牙仍由另一个模拟手柄进程占用。')
    expected = '[Service]\nExecStart=\nExecStart=/usr/libexec/bluetooth/bluetoothd --compat --noplugin=*\n'
    if BLUEZ_OVERRIDE.read_text() != expected:
        raise ValueError('BlueZ 仍有其他会话的自定义配置。')
    BLUEZ_OVERRIDE.unlink()
    subprocess.run(['systemctl', 'daemon-reload'], check=True, timeout=10)
    subprocess.run(['systemctl', 'restart', 'bluetooth'], check=True, timeout=10)


def prepare_radio():
    if Path('/sys/class/bluetooth/hci0').exists():
        return
    shared = '/mnt/wsl/switch-bluetooth-firmware'
    Path(shared).mkdir(exist_ok=True)
    if not os.path.ismount(shared):
        subprocess.run(['mount', '--bind', str(ROOT / 'firmware'), shared], check=True)
    Path('/sys/module/firmware_class/parameters/path').write_text(shared)
    devices = subprocess.check_output([USBIPD, 'list'], text=True, timeout=10)
    device = re.search(r'^\s*(\d+-[\d.]+)\s+0489:e0d8\b', devices, re.M | re.I)
    if not device:
        raise ValueError('Windows 未找到 RZ616 蓝牙设备（0489:E0D8）。')
    subprocess.run([USBIPD, 'attach', '--wsl', '--busid', device[1]], stdout=sys.stderr, check=True, timeout=20)
    for _ in range(25):
        if Path('/sys/class/bluetooth/hci0').exists():
            return
        time.sleep(.2)
    raise ValueError('WSL 没有识别到 RZ616 蓝牙控制器。')


def valid_array(items, maxima):
    return (isinstance(items, list) and len(items) == len(maxima)
            and all(type(value) is int and 0 <= value <= high for value, high in zip(items, maxima)))


def score_frames(score):
    if not isinstance(score, dict) or type(score.get('freePlay')) is not bool:
        raise ValueError('乐谱格式无效。')
    frames = score.get('frames')
    if not isinstance(frames, list) or not frames:
        raise ValueError('乐谱没有按键帧。')
    zr = 128 if score['freePlay'] else 0
    result = []
    for entry in frames:
        if not valid_array(entry, [63, 15, 255, 60000]):
            raise ValueError('乐谱含有无效的手柄帧。')
        mask, hat, ly, ms = entry
        if hat not in HATS or ly not in LEFT_Y or not ms:
            raise ValueError('乐谱含有无效的十字键、摇杆或时长。')
        right = zr | (mask & 1) | ((mask & 2) << 1) | ((mask & 4) << 1) | ((mask & 8) >> 2) | ((mask & 32) << 1)
        left = HATS[hat] | ((mask & 16) << 2)
        result.append((ms, [right, 0, left], [CENTER[0], LEFT_Y[ly], CENTER[2], CENTER[3]]))
    return result


class Controller:
    def __init__(self):
        self.runner = None
        self.closed = threading.Event()
        self.worker = None
        self.cancel = threading.Event()
        self.started = 0
        self.mode = None
        self.error = None
        self.radio_error = None
        self.discoverable = False
        self.connection_enabled = True
        self.radio_running = False
        self.frame_lock = threading.Lock()
        self.frame = ([0, 0, 0], CENTER)
        self.frame_expires = 0
        self.capture_down = False
        self.record_worker = None
        self.record_cancel = threading.Event()
        self.record_at = 0
        self.record_count = 0
        self.record_error = None
        self.radio = threading.Thread(target=self.keep_radio, daemon=True)
        self.radio.start()

    def keep_radio(self):
        while not self.closed.is_set():
            if self.connection_enabled and not self.radio_error:
                self.radio_running = True
                self.run_radio_session()
                self.radio_running = False
            self.closed.wait(.25)

    def run_radio_session(self):
        try:
            prepare_radio()
            subprocess.run(['systemctl', 'start', 'bluetooth'], check=True, timeout=10)
            hidden_since = None
            runner_ready = False
            while self.connection_enabled and not self.closed.is_set():
                try:
                    state = request('status')
                except (OSError, ValueError):
                    self.discoverable = False
                    hidden_since = None
                    if self.runner is None:
                        restore_interrupted_session()
                        self.runner = subprocess.Popen(
                            ['bash', 'poc/run-classic.sh', 'hci0', '--desktop', '--profile', 'pro'],
                            cwd=ROOT / 'pcble2gamepad', env=dict(os.environ, PKEXEC_UID='0'),
                            stdout=sys.stderr, stderr=sys.stderr)
                    elif self.runner.poll() is not None:
                        if not runner_ready:
                            raise ValueError('模拟手柄启动失败，请查看启动窗口。')
                        print(f'模拟手柄意外退出（{self.runner.returncode}），重新开启配对。', file=sys.stderr)
                        self.runner = None
                        runner_ready = False
                else:
                    if self.runner is not None:
                        runner_ready = True
                    self.discoverable = state['state'] == 'waiting' and discoverable()
                    if state['state'] != 'waiting' or self.discoverable:
                        hidden_since = None
                    elif self.runner is not None:
                        now = time.monotonic()
                        if hidden_since is None:
                            hidden_since = now
                        elif now - hidden_since >= 8 and request('status')['state'] == 'waiting':
                            # Let the controller finish handing off the initial pairing first.
                            # Restarting its pairing session restores SDP and visibility, while
                            # the runner keeps the existing Bluetooth link keys.
                            self.stop_runner()
                            runner_ready = False
                            hidden_since = None
                self.closed.wait(.8)
        except (OSError, ValueError, subprocess.SubprocessError) as error:
            self.radio_error = str(error)
            print(self.radio_error, file=sys.stderr)
        finally:
            self.discoverable = False
            try:
                self.stop_runner()
            except (OSError, subprocess.SubprocessError) as error:
                self.radio_error = str(error)
                print(self.radio_error, file=sys.stderr)

    def stop_runner(self):
        if self.runner is not None and self.runner.poll() is None:
            try:
                request('stop')
            except (OSError, ValueError):
                self.runner.terminate()
            self.runner.wait(timeout=12)
        self.runner = None

    def set_connection(self, command):
        if command == 'off':
            self.connection_enabled = False
            self.radio_error = None
            self.cancel.set()
            self.record_cancel.set()
        elif command == 'on':
            self.radio_error = None
            self.connection_enabled = True
        else:
            raise ValueError('无效的手柄连接命令。')
        return self.status()

    def running(self):
        return self.worker is not None and self.worker.is_alive()

    def stop(self):
        self.cancel.set()
        if self.running():
            self.worker.join()

    def emit_frame(self):
        buttons, sticks = self.frame if time.monotonic() < self.frame_expires else ([0, 0, 0], CENTER)
        if self.capture_down:
            buttons = [buttons[0], buttons[1] | 0x20, buttons[2]]
        return request('input', buttons=buttons, sticks=sticks)

    def send_frame(self, buttons, sticks):
        with self.frame_lock:
            self.frame = (buttons, sticks)
            self.frame_expires = time.monotonic() + .5
            return self.emit_frame()

    def release_frame(self):
        with self.frame_lock:
            self.frame_expires = 0
            return self.emit_frame() if self.capture_down else request('release')

    def recording(self):
        return self.record_worker is not None and self.record_worker.is_alive()

    def stop_recording(self):
        self.record_cancel.set()
        if self.recording():
            self.record_worker.join()

    def record_periodically(self):
        try:
            while not self.record_cancel.wait(max(0, self.record_at - time.monotonic())):
                now = time.monotonic()
                self.record_at += RECORD_INTERVAL
                if self.record_at <= now:
                    self.record_at = now + RECORD_INTERVAL
                deadline = now + CAPTURE_HOLD
                while not self.record_cancel.is_set():
                    with self.frame_lock:
                        self.capture_down = True
                        state = self.emit_frame()
                    if not ready(state):
                        raise ValueError('手柄已断开，定时录像已停止。')
                    remaining = deadline - time.monotonic()
                    if remaining <= 0 or self.record_cancel.wait(min(.18, remaining)):
                        break
                with self.frame_lock:
                    self.capture_down = False
                    self.emit_frame()
                if not self.record_cancel.is_set():
                    self.record_count += 1
        except (OSError, ValueError):
            self.record_error = '无法发送截图键，定时录像已停止。'
        finally:
            with self.frame_lock:
                if self.capture_down:
                    self.capture_down = False
                    try:
                        self.emit_frame()
                    except (OSError, ValueError):
                        self.record_error = '无法确认截图键已松开，定时录像已停止。'

    def set_recording(self, command):
        if command == 'stop':
            self.stop_recording()
            self.record_error = None
        elif command == 'start':
            if not self.recording():
                if not ready(request('status')):
                    raise ValueError('请先连接 Switch 2 手柄，再启动定时录像。')
                self.record_count = 0
                self.record_error = None
                self.record_at = time.monotonic() + RECORD_INTERVAL
                self.record_cancel.clear()
                self.record_worker = threading.Thread(target=self.record_periodically, daemon=True)
                self.record_worker.start()
        else:
            raise ValueError('无效的定时录像命令。')
        return self.status()

    def status(self, state=None):
        if not self.connection_enabled:
            state = None
        elif state is None:
            try:
                state = request('status')
            except (OSError, ValueError):
                state = None
        connected = state is not None and ready(state)
        running = self.running()
        recording = self.recording()
        if recording and not connected and self.connection_enabled:
            self.record_error = '手柄已断开，定时录像已停止。'
            self.record_cancel.set()
        return dict(device='ocarina-link', protocol=1, usb=connected, bluetooth=connected,
                    connectionEnabled=self.connection_enabled,
                    connectionBusy=not self.connection_enabled and self.radio_running,
                    pairing=self.connection_enabled and self.discoverable, radioError=self.radio_error,
                    freePlay=True, handoff=True, playing=running and self.mode == 'play',
                    setupBusy=running and self.mode == 'test', playbackError=self.error,
                    recording=recording and connected, recordingError=self.record_error,
                    recordingCount=self.record_count, recordingNext=max(0, (self.record_at-time.monotonic())*1000),
                    elapsed=max(0, (time.monotonic()-self.started)*1000) if running else 0)

    def perform(self, frames):
        deadline = self.started
        try:
            for ms, buttons, sticks in frames:
                deadline += ms / 1000
                while not self.cancel.is_set():
                    if not ready(self.send_frame(buttons, sticks)):
                        raise ValueError('Switch 2 手柄已断开，演奏停止。')
                    remaining = deadline - time.monotonic()
                    if remaining <= 0 or self.cancel.wait(min(remaining, .18)):
                        break
                    if time.monotonic() >= deadline:
                        break
                if self.cancel.is_set():
                    break
        except (OSError, ValueError) as error:
            self.error = str(error) if isinstance(error, ValueError) else '手柄连接中断，演奏停止。'
        finally:
            try:
                self.release_frame()
            except (OSError, ValueError) as error:
                if not self.error:
                    self.error = str(error) if isinstance(error, ValueError) else '手柄断开，已停止发送按键。'

    def handle(self, method, data):
        if method == 'status':
            return self.status()
        if method == 'connection':
            return self.set_connection(data)
        if not self.connection_enabled:
            raise ValueError('手柄连接已关闭。')
        if method == 'record':
            return self.set_recording(data)
        if method == 'stop':
            self.stop()
            self.error = None
            try:
                self.release_frame()
            except (OSError, ValueError):
                return self.status()
            return self.status()
        if self.running():
            if method == 'input' and data == {'buttons': [0, 0, 0], 'sticks': CENTER}:
                return self.status()
            raise ValueError('请先停止当前演奏。')
        if method == 'input':
            if not isinstance(data, dict) or not valid_array(data.get('buttons'), [255]*3) or not valid_array(data.get('sticks'), [4095]*4):
                raise ValueError('键盘手柄帧无效。')
            state = self.send_frame(data['buttons'], data['sticks'])
            if not ready(state):
                raise ValueError('Switch 2 手柄尚未连接。')
            return self.status(state)
        if method == 'play':
            frames = score_frames(data)
            self.mode = 'play'
        elif method == 'handoff' and data == 'test':
            frames = [(550, [0, 0, 64], CENTER)]
            self.mode = 'test'
        else:
            raise ValueError('未知的手柄命令。')
        state = request('status')
        if not ready(state):
            raise ValueError('Switch 2 手柄尚未连接。')
        self.cancel.clear()
        self.error = None
        self.started = time.monotonic()
        self.worker = threading.Thread(target=self.perform, args=(frames,), daemon=True)
        self.worker.start()
        return self.status(state)

    def close(self):
        self.stop_recording()
        self.stop()
        self.closed.set()
        self.radio.join()


class BridgeRequest(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def reply(self, status, data):
        payload = json.dumps(data).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_POST(self):
        if self.path != '/' or self.headers.get('Authorization') != self.server.authorization:
            self.reply(403, {'error': 'WSL 控制服务拒绝了连接。'})
            return
        try:
            length = int(self.headers.get('Content-Length', '-1'))
            if not 0 < length <= 9 * 1024 * 1024:
                raise ValueError('WSL 控制请求大小无效。')
            command = json.loads(self.rfile.read(length))
            self.server.expires = time.monotonic() + 12
            method = command['method']
            if method == 'close':
                self.server.expires = 0
            result = None if method in ('close', 'ping') else self.server.controller.handle(method, command.get('data'))
        except (OSError, ValueError) as error:
            self.reply(409, {'error': str(error) if isinstance(error, ValueError) else '无法连接 WSL 模拟手柄。'})
        else:
            self.reply(200, {'result': result})


def serve(port, token):
    with HTTPServer(('127.0.0.1', port), BridgeRequest) as server:
        server.authorization = 'Bearer ' + token
        server.expires = time.monotonic() + 20
        server.controller = Controller()
        server.timeout = 1
        try:
            while time.monotonic() < server.expires:
                server.handle_request()
        finally:
            server.controller.close()


if __name__ == '__main__':
    serve(int(sys.argv[1]), sys.argv[2])
