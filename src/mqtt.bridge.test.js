import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { openMqtt } from './mqtt.js';

// Fake sockets: the test plays the server through `serve`.
let sockets;
class FakeSocket extends EventTarget {
  static OPEN = 1;
  readyState = 1;
  sent = [];
  constructor(url) {
    super();
    this.url = url;
    sockets.push(this);
  }
  send(text) {
    this.sent.push(text);
  }
  serve(message) {
    this.onmessage({ data: JSON.stringify(message) });
  }
  close() {
    if (this.readyState === 3) return;
    this.readyState = 3;
    this.onclose?.();
    this.dispatchEvent(new Event('close'));
  }
}

let on;
beforeEach(() => {
  vi.useFakeTimers();
  sockets = [];
  vi.stubGlobal('WebSocket', FakeSocket);
  vi.stubGlobal('location', { protocol: 'https:', host: 'efuel.test' });
  vi.stubGlobal('Worker', class { terminate() {} });
  URL.createObjectURL = () => 'blob:x';
  URL.revokeObjectURL = () => {};
  on = { onLine: vi.fn(), onStatus: vi.fn(), onTick: vi.fn(), onClose: vi.fn() };
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function open() {
  const opening = openMqtt(on);
  sockets[0].serve({ ready: true, topic: 'efuel/board1', up: true });
  return opening;
}

it('opens through the bridge and passes lines and status on', async () => {
  const link = await open();
  expect(sockets[0].url).toBe('wss://efuel.test/api/mqtt');
  expect(link.topic).toBe('efuel/board1');
  expect(on.onStatus).toHaveBeenCalledWith(true);
  await link.write('PUMP OFF\n');
  expect(sockets[0].sent).toEqual(['PUMP OFF']);
  sockets[0].serve({ line: 'ACTION_ACK PUMP OK' });
  expect(on.onLine).toHaveBeenCalledWith('ACTION_ACK PUMP OK');
});

it('fails with the server error', async () => {
  const opening = openMqtt(on);
  sockets[0].serve({ error: 'login diperlukan' });
  sockets[0].close();
  await expect(opening).rejects.toThrow('login diperlukan');
});

it('swaps sockets before the function times out, with no status blip', async () => {
  const link = await open();
  await vi.advanceTimersByTimeAsync(240000);
  expect(sockets).toHaveLength(2);
  sockets[1].serve({ line: 'from the new socket, before it takes over' });
  sockets[1].serve({ ready: true, topic: 'efuel/board1', up: true });
  await vi.advanceTimersByTimeAsync(0);
  expect(sockets[0].readyState).toBe(3);
  expect(on.onStatus).toHaveBeenCalledTimes(1); // still the first `true`
  expect(on.onLine).not.toHaveBeenCalled();
  await link.write('MQ');
  expect(sockets[1].sent).toEqual(['MQ']);
});

it('reports a dropped socket and reconnects', async () => {
  const link = await open();
  sockets[0].close();
  expect(on.onStatus).toHaveBeenLastCalledWith(false);
  await expect(link.write('MQ')).rejects.toThrow('terputus');
  await vi.advanceTimersByTimeAsync(2000);
  sockets[1].serve({ ready: true, topic: 'efuel/board1', up: true });
  await vi.advanceTimersByTimeAsync(0);
  expect(on.onStatus).toHaveBeenLastCalledWith(true);
  await link.close();
  expect(on.onClose).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(300000);
  expect(sockets).toHaveLength(2);
});
