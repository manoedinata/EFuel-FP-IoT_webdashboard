import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// A fake board behind the real store: `replies` answers requests, `beat` is its heartbeat.
const board = vi.hoisted(() => ({ port: null, sent: [], replies: {}, uptime: 0 }));
vi.mock('./serial/port.js', () => ({
  isSupported: () => true,
  grantedPorts: async () => [],
  openPort: async (port) => {
    board.port = port;
    return {
      info: {},
      close: async () => port.onClose(null),
      write: async (text) => {
        const line = text.trim();
        board.sent.push(line);
        const reply = board.replies[line];
        if (reply) port.onLine(reply);
      },
    };
  },
}));

let store;
let recorder;

async function beat(times = 1) {
  for (let i = 0; i < times; i++) {
    await vi.advanceTimersByTimeAsync(500);
    board.uptime += 500;
    board.port.onLine(`EVENT HEARTBEAT ${board.uptime}`);
    await vi.advanceTimersByTimeAsync(0);
  }
}

beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubGlobal('localStorage', { setItem() {}, getItem() {}, removeItem() {} });
  vi.resetModules();
  Object.assign(board, {
    sent: [],
    uptime: 0,
    replies: {
      MQ: 'EVENT MQ MQ2 6986 1.310 MQ3 3378 0.633 MQ5 1000 0.188 MQ6 2000 0.375 MQ135 4160 0.780',
      'ACTION_RESP WIFI_CONNECT': 'EVENT WIFI_CONNECT OFF',
      'ACTION_RESP WIFI_TXPOWER': 'EVENT WIFI_TXPOWER LOW 8.50',
      'ACTION_RESP PUMP': 'EVENT PUMP OFF',
      'PUMP ON': 'ACTION_ACK PUMP OK',
      'PUMP ON 7': 'ACTION_ACK PUMP OK', // 2 s of sampel + 5
      'PUMP OFF': 'ACTION_ACK PUMP OK',
    },
  });
  store = await import('./store.js');
  recorder = await import('./recorder.js');
  await store.connect();
  await beat(6);
  recorder.rec.form.label = 'pertalite';
  recorder.start();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a run', () => {
  it('samples once a second and leaves WiFi alone', async () => {
    board.sent = [];
    await beat(10);
    expect(recorder.rec.run.rows).toHaveLength(5);
    expect(board.sent).not.toContain('ACTION_RESP WIFI_CONNECT');
  });

  it('holds a phase past its target until the click, and ends bilas by itself', async () => {
    const { rec, nextPhase } = recorder;
    rec.run.seconds = { baseline: 1, sampel: 1, bilas: 2 };
    await beat(8);
    expect(rec.run.phase).toBe('baseline');
    nextPhase();
    await beat(8);
    expect(rec.run.phase).toBe('sampel');
    nextPhase();
    await beat(2);
    expect(rec.run.phase).toBe('bilas');
    await beat(3);
    expect(rec.run).toBe(null);
    expect(rec.runs[0].status).toBe('selesai');
    expect([...new Set(rec.runs[0].rows.map((r) => r.phase))]).toEqual(recorder.PHASES);
  });

  it('with sampel and bilas at 0, ends by itself after baseline', async () => {
    const { rec, finish } = recorder;
    await finish('terputus');
    rec.seconds = { baseline: 2, sampel: 0, bilas: 0 };
    await recorder.start();
    await beat(6);
    expect(rec.run).toBe(null);
    expect(rec.runs[0].status).toBe('selesai');
    expect([...new Set(rec.runs[0].rows.map((r) => r.phase))]).toEqual(['baseline']);
  });

  it('with bilas at 0, ends by itself after sampel', async () => {
    const { rec } = recorder;
    rec.run.seconds = { baseline: 1, sampel: 2, bilas: 0 };
    recorder.nextPhase();
    await beat(6);
    expect(rec.run).toBe(null);
    expect(rec.runs[0].status).toBe('selesai');
  });

  it('on automatic, turns the pump off after a last sampel, and never on without sampel', async () => {
    const { rec, finish } = recorder;
    await finish('terputus');
    rec.form.auto = true;
    rec.seconds = { baseline: 1, sampel: 2, bilas: 0 };
    board.sent = [];
    await recorder.start();
    await beat(16);
    expect(rec.runs[0].status).toBe('selesai');
    expect(board.sent.filter((l) => l.startsWith('PUMP'))).toEqual(['PUMP OFF', 'PUMP ON 7', 'PUMP OFF']);

    rec.seconds = { baseline: 1, sampel: 0, bilas: 1 };
    board.sent = [];
    await recorder.start();
    await beat(12);
    expect(rec.runs[0].status).toBe('selesai');
    expect(Object.keys(rec.runs[0].phaseAt)).toEqual(['baseline', 'bilas']);
    expect(board.sent).not.toContainEqual(expect.stringContaining('PUMP ON'));
  });

  it('leaves a failed read empty and counts it', async () => {
    await beat(2);
    board.replies.MQ = board.replies.MQ.replace('MQ3 3378 0.633', 'MQ3 - -');
    await beat(2);
    const { run } = recorder.rec;
    expect(run.rows.at(-1).values).toEqual({
      MQ2: { raw: 6986, volts: 1.31 },
      MQ3: null,
      MQ5: { raw: 1000, volts: 0.188 },
      MQ6: { raw: 2000, volts: 0.375 },
      MQ135: { raw: 4160, volts: 0.78 },
    });
    expect(run.failures).toBe(1);
    expect(store.state.sensors.MQ3.error).toContain('gagal membaca MQ3');
    expect(store.state.sensors.MQ5.error).toBe('');
  });

  it.each([
    ['ACTION_ACK UNKNOWN ERROR', 'tidak mengenali MQ'], // firmware that lacks the request
    ['ACTION_ACK MQ ERROR', 'gagal membaca MQ'],
  ])('keeps recording, and the log clean, on %s', async (ack, error) => {
    board.replies.MQ = ack;
    await beat(2);
    const { run } = recorder.rec;
    expect(Object.values(run.rows.at(-1).values)).toEqual(Array(5).fill(null));
    expect(run.failures).toBe(5);
    for (const name of store.SENSORS) expect(store.state.sensors[name].error).toContain(error);
    expect(store.state.log.map((l) => l.text)).not.toContain(ack);
    board.replies.NOPE = 'ACTION_ACK UNKNOWN ERROR';
    await store.sendRaw('NOPE');
    expect(store.state.log.at(-1).text).toBe('ACTION_ACK UNKNOWN ERROR');
  });

  it('skips reads for a second after a pump switch, and records the pump', async () => {
    await beat(1);
    const before = recorder.rec.run.rows.length;
    await store.sendRaw('PUMP ON');
    await beat(1);
    expect(recorder.rec.run.rows).toHaveLength(before);
    await beat(3);
    expect(recorder.rec.run.rows.length).toBeGreaterThan(before);
    expect(recorder.rec.run.rows.at(-1).pump).toBe('ON');
  });

  it.each([
    ['the port closes', () => store.disconnect()],
    ['the board reboots', () => board.port.onLine('EVENT HEARTBEAT 10')],
  ])('ends as terputus and keeps its rows when %s', async (_, lose) => {
    await beat(4);
    await lose();
    expect(recorder.rec.run).toBe(null);
    expect(recorder.rec.runs[0].status).toBe('terputus');
    expect(recorder.rec.runs[0].rows).toHaveLength(2);
  });
});

describe('automatic pump', () => {
  const pumpLines = () => board.sent.filter((line) => line.startsWith('PUMP'));

  beforeEach(async () => {
    await recorder.finish('terputus');
    recorder.rec.form.auto = true;
    recorder.rec.seconds = { baseline: 2, sampel: 2, bilas: 2 };
    board.sent = [];
  });

  it('switches the pump with the phases, once each', async () => {
    await recorder.start();
    expect(pumpLines()).toEqual(['PUMP OFF']);
    await beat(5);
    expect(recorder.rec.run.phase).toBe('sampel');
    expect(pumpLines()).toEqual(['PUMP OFF', 'PUMP ON 7']);
    await beat(5);
    expect(recorder.rec.run.phase).toBe('bilas');
    await beat(5);
    expect(recorder.rec.run).toBe(null);
    expect(recorder.rec.runs[0]).toMatchObject({ status: 'selesai', auto: true });
    expect(pumpLines()).toEqual(['PUMP OFF', 'PUMP ON 7', 'PUMP OFF']);
    expect(recorder.rec.error).not.toMatch(/pump|pompa/i);
  });

  it('does not start when the first PUMP OFF fails', async () => {
    board.replies['PUMP OFF'] = 'ACTION_ACK PUMP ERROR';
    await recorder.start();
    expect(recorder.rec.run).toBe(null);
    expect(recorder.rec.error).toContain('PUMP OFF gagal');
  });

  it('ends the run and turns the pump off when PUMP ON is rejected', async () => {
    board.replies['PUMP ON 7'] = 'ACTION_ACK PUMP ERROR';
    await recorder.start();
    await beat(5);
    expect(recorder.rec.run).toBe(null);
    expect(recorder.rec.runs[0].status).toBe('terputus');
    expect(recorder.rec.error).toContain('Firmware');
    expect(pumpLines()).toEqual(['PUMP OFF', 'PUMP ON 7', 'PUMP OFF']);
  });

  it.each([
    ['Hentikan', () => recorder.finish('terputus')],
    ['Disconnect', () => store.disconnect()],
  ])('turns the pump off on %s during sampel', async (_, stop) => {
    await recorder.start();
    await beat(5);
    await stop();
    expect(recorder.rec.runs[0].status).toBe('terputus');
    expect(pumpLines().at(-1)).toBe('PUMP OFF');
  });

  it('says so when the pump cannot be turned off', async () => {
    await recorder.start();
    await beat(5);
    board.replies['PUMP OFF'] = 'ACTION_ACK PUMP ERROR';
    await recorder.finish('terputus');
    expect(recorder.rec.error).toContain('PUMP OFF gagal');
  });

  it('sends PUMP once while its ack is pending, and Hentikan then still sends OFF', async () => {
    delete board.replies['PUMP ON 7'];
    await recorder.start();
    while (!pumpLines().includes('PUMP ON 7')) await beat();
    await vi.advanceTimersByTimeAsync(400);
    board.port.onLine(`EVENT HEARTBEAT ${board.uptime + 1}`);
    board.port.onLine(`EVENT HEARTBEAT ${board.uptime + 2}`);
    expect(recorder.rec.run.phase).toBe('baseline');
    const stopped = recorder.finish('terputus');
    board.port.onLine('ACTION_ACK PUMP OK');
    await stopped;
    expect(pumpLines()).toEqual(['PUMP OFF', 'PUMP ON 7', 'PUMP OFF']);
    expect(recorder.rec.run).toBe(null);
  });
});

describe('toCsv', () => {
  // The row has no MQ2, MQ5 or MQ6, like the runs saved before those were added.
  it('writes one line per row, quoting fields and leaving failed reads empty', () => {
    const at = Date.now();
    const csv = recorder.toCsv([
      {
        id: '20261210-143005', label: 'pertalite, "90"', operator: 'A', suhu: 28.5,
        kelembapan: '', catatan: 'dua\nbaris', status: 'selesai', startedAt: at - 1500,
        rows: [{ at, phase: 'sampel', pump: 'OFF', values: { MQ3: { raw: -1, volts: 0 }, MQ135: null } }],
      },
    ]);
    expect(csv).toBe(
      'run_id,label,operator,suhu_c,kelembapan,catatan,status,fase,waktu,t_detik,' +
        'mq2_raw,mq2_volt,mq3_raw,mq3_volt,mq5_raw,mq5_volt,mq6_raw,mq6_volt,' +
        'mq135_raw,mq135_volt,pompa\r\n' +
        '20261210-143005,"pertalite, ""90""",A,28.5,,"dua\nbaris",selesai,sampel,' +
        `${recorder.localIso(at)},1.5,,,-1,0.000,,,,,,,OFF\r\n`,
    );
  });

  it('writes times that name the same instant', () => {
    const at = 1765350005123;
    expect(Date.parse(recorder.localIso(at))).toBe(at);
  });
});

describe('progressOf', () => {
  const run = (phase, phaseAt, seconds = { baseline: 60, sampel: 120, bilas: 0 }) => ({
    phase,
    phaseAt,
    seconds,
  });

  it('counts finished phases in full and the current one by the clock', () => {
    expect(recorder.progressOf(run('sampel', { baseline: 0, sampel: 90_000 }), 120_000)).toBe(0.5);
  });

  it('stops at the end of a phase that runs over', () => {
    expect(recorder.progressOf(run('baseline', { baseline: 0 }), 600_000)).toBeCloseTo(1 / 3);
  });

  it('is 0 when no phase has any time', () => {
    expect(recorder.progressOf(run('baseline', { baseline: 0 }, { baseline: 0, sampel: 0, bilas: 0 }), 5000)).toBe(0);
  });
});

describe('without /api', () => {
  // `npm run dev` answers /api with the page itself.
  it('keeps the runs in the browser and reports no error about the database', async () => {
    vi.stubGlobal('fetch', async () => new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } }));
    await recorder.loadRuns();
    expect(recorder.rec.noApi).toBe(true);
    expect(recorder.rec.error).not.toContain('database');
    vi.unstubAllGlobals();
  });
});
