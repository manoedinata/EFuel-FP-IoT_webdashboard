import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The real store over a fake broker: `replies` answers requests.
const broker = vi.hoisted(() => ({ on: null, sent: [], replies: {}, status: true }));
vi.mock('./mqtt.js', () => ({
  openMqtt: async (on) => {
    broker.on = on;
    if (broker.status !== null) on.onStatus(broker.status);
    return {
      close: async () => on.onClose(null),
      write: async (text) => {
        const line = text.trim();
        broker.sent.push(line);
        if (broker.replies[line]) on.onLine(broker.replies[line]);
      },
    };
  },
}));

let store;
let recorder;
const pumpLines = () => broker.sent.filter((line) => line.startsWith('PUMP'));

async function tick(times) {
  for (let i = 0; i < times; i++) {
    await vi.advanceTimersByTimeAsync(500);
    broker.on.onTick();
    await vi.advanceTimersByTimeAsync(0);
  }
}

beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubGlobal('localStorage', { setItem() {}, getItem() {}, removeItem() {} });
  vi.resetModules();
  Object.assign(broker, {
    sent: [],
    status: true,
    replies: {
      MQ: 'EVENT MQ MQ2 6986 1.310 MQ3 3378 0.633 MQ5 1000 0.188 MQ6 2000 0.375 MQ135 4160 0.780',
      'ACTION_RESP WIFI_CONNECT': 'EVENT WIFI_CONNECT OFF',
      'ACTION_RESP WIFI_TXPOWER': 'EVENT WIFI_TXPOWER LOW 8.50',
      'ACTION_RESP PUMP': 'EVENT PUMP OFF',
      'PUMP OFF': 'ACTION_ACK PUMP OK',
      'PUMP ON': 'ACTION_ACK PUMP OK',
      'PUMP ON 10': 'ACTION_ACK PUMP OK',
    },
  });
  store = await import('./store.js');
  recorder = await import('./recorder.js');
  await store.connect({ mqtt: { url: 'wss://x', topic: 't' } });
  await tick(4);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('over MQTT', () => {
  it('stays online without a heartbeat, and follows the status topic', async () => {
    await tick(20);
    expect(store.state.link).toBe('online');
    broker.on.onStatus(false);
    expect(store.state).toMatchObject({ link: 'stale', pump: '' });
    broker.sent = [];
    await tick(6);
    expect(broker.sent).toEqual([]);
    broker.on.onStatus(true);
    await tick(1);
    expect(store.state).toMatchObject({ link: 'online', pump: 'OFF' });
  });

  it('is stale until the board says online', async () => {
    await store.disconnect();
    expect(store.state).toMatchObject({ link: 'offline', via: '' });
    broker.status = null;
    await store.connect({ mqtt: { url: 'wss://x', topic: 't' } });
    expect(store.state.link).toBe('stale');
  });

  it('reconnects by itself after a reload, until disconnected by hand', async () => {
    const kept = {};
    vi.stubGlobal('localStorage', {
      setItem: (k, v) => (kept[k] = v),
      getItem: (k) => kept[k] ?? null,
      removeItem: (k) => delete kept[k],
    });
    const login = { url: 'wss://x', topic: 't', username: 'u', password: 'p' };
    const reload = async () => {
      vi.resetModules();
      store = await import('./store.js');
      await store.restoreConnection();
    };
    await store.disconnect();
    store.saveBroker({ ...login, remember: true });
    await store.connectMqtt();
    await reload();
    expect(store.state.via).toBe('mqtt');
    await store.disconnect();
    await reload();
    expect(store.state.via).toBe('');
    store.saveBroker({ ...login, remember: false });
    await store.connectMqtt();
    expect(store.state.via).toBe('mqtt');
    expect(kept['efuel.mqtt']).not.toContain('"p"');
    await reload();
    expect(store.state.via).toBe('');
    expect(store.brokerReady()).toBe(false);
  });

  it('never sends a WiFi password or another USB-only request', async () => {
    await store.startScan();
    await store.sendRaw('WIFI_CONNECT rumah rahasia');
    expect(store.state.error).toContain('USB');
    expect(broker.sent.join()).not.toMatch(/rahasia|WIFI_SCAN/);
  });

  it('ignores the ack to another host, and asks what it did to the pump', async () => {
    delete broker.replies['ACTION_RESP PUMP'];
    broker.sent = [];
    broker.on.onLine('ACTION_ACK PUMP OK');
    await tick(1);
    expect(broker.sent).toContain('ACTION_RESP PUMP');
    broker.on.onLine('ACTION_ACK WIFI_SCAN OK');
    broker.on.onLine('EVENT PUMP ON');
    expect(store.state.pump).toBe('ON');
  });

  it('does not trust an ack when the board says the pump is otherwise', async () => {
    broker.replies['ACTION_RESP PUMP'] = 'EVENT PUMP ON';
    expect(await store.setPump(false)).toBe(false);
    expect(store.state.error).toContain('pompa');
    broker.replies['ACTION_RESP PUMP'] = 'EVENT PUMP OFF';
    expect(await store.setPump(false)).toBe(true);
  });

  it('samples once a second, and a dropped link ends the run with the pump off', async () => {
    recorder.rec.form.auto = true;
    recorder.rec.seconds = { baseline: 2, sampel: 5, bilas: 2 };
    await recorder.start();
    await tick(3);
    expect(recorder.rec.run.rows.length).toBeGreaterThan(0);
    broker.replies['ACTION_RESP PUMP'] = 'EVENT PUMP ON';
    await tick(3);
    expect(recorder.rec.run.phase).toBe('sampel');
    broker.on.onStatus(false);
    broker.replies['ACTION_RESP PUMP'] = 'EVENT PUMP OFF';
    broker.on.onStatus(true);
    await tick(2);
    expect(recorder.rec.runs[0].status).toBe('terputus');
    expect(pumpLines()).toEqual(['PUMP OFF', 'PUMP ON 10', 'PUMP OFF']);
  });
});
