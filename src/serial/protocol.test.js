import { describe, expect, it, vi } from 'vitest';
import { createRequester, decode, encode, parseLine, parseScan, parseSensors, MAX_LINE } from './protocol.js';

describe('encode', () => {
  it('escapes spaces and percent signs', () => {
    expect(encode('My Home #2')).toBe('My%20Home%20#2');
    expect(encode('100% pure')).toBe('100%25%20pure');
  });
});

describe('parseSensors', () => {
  const parse = (line) => parseSensors(parseLine(line).tokens);

  it('finds sensors by name, and takes one it does not know', () => {
    expect(parse('EVENT MQ MQ3 -1 0.000 MQ2 12128 2.274 MQ9 5 0.001')).toEqual({
      MQ2: { raw: 12128, volts: 2.274 },
      MQ3: { raw: -1, volts: 0 },
      MQ9: { raw: 5, volts: 0.001 },
    });
  });

  it('gives null for a sensor that was not read, or was cut off', () => {
    expect(parse('EVENT MQ MQ2 - - MQ3 1025 0.192 MQ5 107')).toEqual({
      MQ2: null,
      MQ3: { raw: 1025, volts: 0.192 },
      MQ5: null,
    });
  });
});

describe('decode', () => {
  it('undoes encode, including a multi-byte character', () => {
    expect(decode('My%20Home%20#2')).toBe('My Home #2');
    expect(decode('100%25%20pure')).toBe('100% pure');
    expect(decode(encode('café ☕'))).toBe('café ☕');
  });

  it('keeps an invalid escape literally', () => {
    expect(decode('100%')).toBe('100%');
    expect(decode('%zz')).toBe('%zz');
  });
});

describe('parseScan', () => {
  const split = (line) => line.split(' ');

  it('reads the groups of three that follow count and age', () => {
    expect(
      parseScan(split('EVENT WIFI_SCAN RESULT 2 2318 D-23 -80 WPA2_PSK ITS%20D23%204G -93 OPEN')),
    ).toEqual({
      status: 'RESULT',
      ageMs: 2318,
      networks: [
        { ssid: 'D-23', rssi: -80, auth: 'WPA2_PSK' },
        { ssid: 'ITS D23 4G', rssi: -93, auth: 'OPEN' },
      ],
    });
  });

  it('gives an empty list for every other status', () => {
    for (const status of ['SCANNING', 'OFF', 'FAILED']) {
      expect(parseScan(split(`EVENT WIFI_SCAN ${status}`))).toEqual({
        status,
        ageMs: null,
        networks: [],
      });
    }
    expect(parseScan(split('EVENT WIFI_SCAN RESULT 0 120')).networks).toEqual([]);
  });

  it('keeps what arrived when the line is cut short', () => {
    expect(parseScan(split('EVENT WIFI_SCAN RESULT 3 10 A -40 OPEN')).networks).toHaveLength(1);
  });
});

describe('parseLine', () => {
  it('splits an event and keeps trailing fields', () => {
    expect(parseLine('EVENT WIFI_CONNECT CONNECTED 192.168.1.50 AA:BB\r')).toEqual({
      kind: 'event',
      tokens: ['EVENT', 'WIFI_CONNECT', 'CONNECTED', '192.168.1.50', 'AA:BB'],
      text: 'EVENT WIFI_CONNECT CONNECTED 192.168.1.50 AA:BB',
    });
  });

  it('marks acks, boot output and blank lines', () => {
    expect(parseLine('EVENT HEARTBEAT 1234').kind).toBe('event');
    expect(parseLine('ACTION_ACK PUMP OK').kind).toBe('ack');
    expect(parseLine('rst:0x1 (POWERON)').kind).toBe('other');
    expect(parseLine('  ')).toBeNull();
  });
});

describe('createRequester', () => {
  const fakeTimers = () => {
    const timers = new Map();
    let next = 1;
    return {
      opts: {
        setTimer: (fn) => {
          timers.set(next, fn);
          return next++;
        },
        clearTimer: (id) => timers.delete(id),
      },
      fire: () => {
        const [id, fn] = [...timers.entries()][0];
        timers.delete(id);
        fn();
      },
      count: () => timers.size,
    };
  };

  it('resolves an action request on its ack', async () => {
    const write = vi.fn().mockResolvedValue();
    const r = createRequester(write);
    const done = r.send('PUMP ON');
    await Promise.resolve();
    expect(write).toHaveBeenCalledWith('PUMP ON\n');
    r.handleAck(['ACTION_ACK', 'PUMP', 'OK']);
    expect(await done).toEqual(['ACTION_ACK', 'PUMP', 'OK']);
    expect(r.busy).toBe(false);
  });

  it('rejects an action request the board refused', async () => {
    const r = createRequester(vi.fn().mockResolvedValue());
    const done = r.send('WIFI_SCAN MAYBE');
    r.handleAck(['ACTION_ACK', 'WIFI_SCAN', 'ERROR']);
    await expect(done).rejects.toThrow('board menolak WIFI_SCAN');
  });

  it('names the request itself when the board knows no such word', async () => {
    const r = createRequester(vi.fn().mockResolvedValue());
    const done = r.send('PUMMP ON');
    r.handleAck(['ACTION_ACK', 'UNKNOWN', 'ERROR']);
    await expect(done).rejects.toThrow('board menolak PUMMP');
  });

  it('rejects a query the board acked instead of answering', async () => {
    const r = createRequester(vi.fn().mockResolvedValue());
    const done = r.query('PUMPP');
    r.handleAck(['ACTION_ACK', 'ACTION_RESP', 'ERROR']);
    await expect(done).rejects.toThrow('board tidak mengenali PUMPP');
  });

  it('reads a sensor by its bare name and resolves with its event', async () => {
    const write = vi.fn().mockResolvedValue();
    const r = createRequester(write);
    const done = r.read('MQ3');
    await Promise.resolve();
    expect(write).toHaveBeenCalledWith('MQ3\n');
    r.handleEvent(['EVENT', 'MQ135', '4160', '0.780']); // not ours
    r.handleEvent(['EVENT', 'MQ', 'MQ3', '1', '0.000']); // nor this
    r.handleEvent(['EVENT', 'MQ3', '3378', '0.633']);
    expect(await done).toEqual(['EVENT', 'MQ3', '3378', '0.633']);
  });

  it('rejects a sensor read the ADC did not answer', async () => {
    const r = createRequester(vi.fn().mockResolvedValue());
    const done = r.read('MQ135');
    r.handleAck(['ACTION_ACK', 'MQ135', 'ERROR']);
    await expect(done).rejects.toThrow('board gagal membaca MQ135');
  });

  it('leaves acks to another host alone', async () => {
    const r = createRequester(vi.fn().mockResolvedValue());
    const read = r.read('MQ3');
    const pump = r.send('PUMP OFF');
    expect(r.handleAck(['ACTION_ACK', 'PUMP', 'OK'])).toBe(false);
    r.handleEvent(['EVENT', 'MQ3', '3378', '0.633']);
    await read;
    expect(r.handleAck(['ACTION_ACK', 'WIFI_SCAN', 'OK'])).toBe(false);
    expect(r.handleAck(['ACTION_ACK', 'PUMP', 'OK'])).toBe(true);
    await pump;
  });

  it('resolves a query with the event for that action', async () => {
    const write = vi.fn().mockResolvedValue();
    const r = createRequester(write);
    const done = r.query('WIFI_CONNECT');
    await Promise.resolve();
    expect(write).toHaveBeenCalledWith('ACTION_RESP WIFI_CONNECT\n');
    expect(r.busy).toBe(true);
    r.handleEvent(['EVENT', 'WIFI_CONNECT', 'NO_SAVED']);
    expect(await done).toEqual(['EVENT', 'WIFI_CONNECT', 'NO_SAVED']);
    expect(r.busy).toBe(false);
  });

  it('ignores an event for another action', async () => {
    const r = createRequester(vi.fn().mockResolvedValue());
    const done = r.query('WIFI_CONNECT');
    r.handleEvent(['EVENT', 'PUMP', 'ON']);
    expect(r.busy).toBe(true);
    r.handleEvent(['EVENT', 'WIFI_CONNECT', 'CONNECTING']);
    expect((await done)[2]).toBe('CONNECTING');
  });

  it('holds the second query until the first one is answered', async () => {
    const write = vi.fn().mockResolvedValue();
    const r = createRequester(write);
    const first = r.query('WIFI_CONNECT');
    r.query('PUMP');
    await Promise.resolve();
    expect(write).toHaveBeenCalledTimes(1);
    r.handleEvent(['EVENT', 'WIFI_CONNECT', 'NO_SAVED']);
    await first;
    await Promise.resolve();
    expect(write).toHaveBeenNthCalledWith(2, 'ACTION_RESP PUMP\n');
  });

  it('rejects a query on timeout and moves on', async () => {
    const timers = fakeTimers();
    const write = vi.fn().mockResolvedValue();
    const r = createRequester(write, timers.opts);
    const first = r.query('WIFI_SCAN');
    r.query('PUMP');
    timers.fire();
    await expect(first).rejects.toThrow(/tidak menjawab/);
    await Promise.resolve();
    expect(write).toHaveBeenNthCalledWith(2, 'ACTION_RESP PUMP\n');
  });

  it('rejects everything on reset and leaves no timer armed', async () => {
    const timers = fakeTimers();
    const r = createRequester(vi.fn().mockResolvedValue(), timers.opts);
    const first = r.query('WIFI_CONNECT');
    const second = r.query('PUMP');
    r.reset('board menyala ulang');
    await expect(first).rejects.toThrow('board menyala ulang');
    await expect(second).rejects.toThrow('board menyala ulang');
    expect(timers.count()).toBe(0);
    expect(r.busy).toBe(false);
  });

  it('refuses a line the firmware would cut off', async () => {
    const r = createRequester(vi.fn().mockResolvedValue());
    await expect(r.send('WIFI_CONNECT ' + 'x'.repeat(MAX_LINE))).rejects.toThrow(
      /melebihi 128/,
    );
  });
});
