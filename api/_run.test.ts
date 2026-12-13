import { describe, expect, it } from 'vitest';
import { BadRun, parseRun, toClient } from './_run.ts';

const run = {
  id: '20261210-143005',
  label: 'Pertalite',
  operator: '',
  suhu: '',
  kelembapan: 61,
  catatan: 'a,b',
  auto: true,
  status: 'selesai',
  startedAt: 1765351805000,
  phase: 'bilas',
  phaseAt: { baseline: 1765351805000, sampel: 1765351865000 },
  seconds: { baseline: 60, sampel: 120, bilas: 180 },
  failures: 1,
  rows: [
    { at: 1765351806000, phase: 'baseline', pump: 'OFF', values: { MQ2: { raw: 812, volts: 0.654 }, MQ3: null } },
  ],
};

describe('parseRun', () => {
  it('maps a recorder run to database rows', () => {
    const { run: r, readings } = parseRun(run);
    expect(r.suhu).toBeNull();
    expect(r.kelembapan).toBe(61);
    expect(r.startedAt.getTime()).toBe(run.startedAt);
    expect(r).not.toHaveProperty('phase');
    expect(readings).toEqual([
      { runId: run.id, at: new Date(1765351806000), phase: 'baseline', pump: 'OFF', values: run.rows[0].values },
    ]);
  });

  it.each([
    ['a bad id', { id: '../x' }],
    ['an unknown status', { status: 'x' }],
    ['rows that are not a list', { rows: 'x' }],
    ['a reading with text for volts', { rows: [{ ...run.rows[0], values: { MQ2: { raw: 1, volts: 'x' } } }] }],
    ['a reading without a time', { rows: [{ phase: 'baseline', values: {} }] }],
  ])('refuses %s', (_, change) => {
    expect(() => parseRun({ ...run, ...change })).toThrow(BadRun);
  });
});

it('toClient gives back the recorder shape', () => {
  const { run: r, readings } = parseRun(run);
  const back = toClient({ ...r, readings });
  const { phase, ...rest } = run;
  expect(back).toMatchObject({ ...rest, suhu: '', stored: true, rowCount: 1 });
});
