import { describe, expect, it, vi } from 'vitest';
import { createRequester, encode, parseLine, MAX_LINE } from './protocol.js';

describe('encode', () => {
  it('escapes spaces and percent signs', () => {
    expect(encode('My Home #2')).toBe('My%20Home%20#2');
    expect(encode('100% pure')).toBe('100%25%20pure');
  });
});

describe('parseLine', () => {
  it('splits a reply and keeps trailing fields', () => {
    expect(parseLine('ACTION_RESP WIFI CONNECTED 192.168.1.50 AA:BB\r')).toEqual({
      kind: 'resp',
      tokens: ['ACTION_RESP', 'WIFI', 'CONNECTED', '192.168.1.50', 'AA:BB'],
      text: 'ACTION_RESP WIFI CONNECTED 192.168.1.50 AA:BB',
    });
  });

  it('marks events and boot output', () => {
    expect(parseLine('EVENT HEARTBEAT 1234').kind).toBe('event');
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

  it('resolves on the final reply', async () => {
    const write = vi.fn().mockResolvedValue();
    const r = createRequester(write);
    const done = r.send('STATUS WIFI');
    await Promise.resolve();
    expect(write).toHaveBeenCalledWith('STATUS WIFI\n');
    r.handleResp(['ACTION_RESP', 'WIFI', 'NO_SAVED']);
    expect(await done).toEqual(['ACTION_RESP', 'WIFI', 'NO_SAVED']);
    expect(r.busy).toBe(false);
  });

  it('treats WIFI CONNECTING as interim and waits for the result', async () => {
    const r = createRequester(vi.fn().mockResolvedValue());
    const done = r.send('WIFI_CONNECT home secret');
    r.handleResp(['ACTION_RESP', 'WIFI', 'CONNECTING']);
    expect(r.busy).toBe(true);
    r.handleResp(['ACTION_RESP', 'WIFI', 'FAIL_CONNECT', 'AUTH_FAIL']);
    expect((await done)[2]).toBe('FAIL_CONNECT');
  });

  it('holds the second request until the first one is answered', async () => {
    const write = vi.fn().mockResolvedValue();
    const r = createRequester(write);
    const first = r.send('STATUS WIFI');
    r.send('PUMP ON');
    await Promise.resolve();
    expect(write).toHaveBeenCalledTimes(1);
    r.handleResp(['ACTION_RESP', 'WIFI', 'NO_SAVED']);
    await first;
    await Promise.resolve();
    expect(write).toHaveBeenNthCalledWith(2, 'PUMP ON\n');
  });

  it('rejects on timeout and moves on', async () => {
    const timers = fakeTimers();
    const write = vi.fn().mockResolvedValue();
    const r = createRequester(write, timers.opts);
    const first = r.send('STATUS WIFI');
    r.send('PUMP OFF');
    timers.fire();
    await expect(first).rejects.toThrow(/timeout/);
    await Promise.resolve();
    expect(write).toHaveBeenNthCalledWith(2, 'PUMP OFF\n');
  });

  it('rejects everything on reset and leaves no timer armed', async () => {
    const timers = fakeTimers();
    const r = createRequester(vi.fn().mockResolvedValue(), timers.opts);
    const first = r.send('STATUS WIFI');
    const second = r.send('PUMP ON');
    r.reset('the board rebooted');
    await expect(first).rejects.toThrow('the board rebooted');
    await expect(second).rejects.toThrow('the board rebooted');
    expect(timers.count()).toBe(0);
    expect(r.busy).toBe(false);
  });

  it('refuses a line the firmware would cut off', async () => {
    await expect(r_longLine()).rejects.toThrow(/longer than 128/);
    function r_longLine() {
      const r = createRequester(vi.fn().mockResolvedValue());
      return r.send('WIFI_CONNECT ' + 'x'.repeat(MAX_LINE));
    }
  });
});
