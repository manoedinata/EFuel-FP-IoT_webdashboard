import { describe, expect, it } from 'vitest';
import { fromCsv } from './csv.js';
import { toCsv } from './recorder.js';

const values = { MQ2: { raw: 1, volts: 1.5 }, MQ3: null, MQ5: { raw: 2, volts: 0.25 }, MQ6: { raw: 3, volts: 2 }, MQ135: { raw: 0, volts: 0 } };
const run = {
  id: '20261216-010203', label: 'a, "b"', operator: '', suhu: '', kelembapan: '', catatan: 'dua\nbaris',
  status: 'selesai', startedAt: 1765350005000,
  rows: [{ at: 1765350006500, phase: 'baseline', pump: 'OFF', values }],
};

describe('fromCsv', () => {
  it('reads back what toCsv wrote, with failed reads as null', () => {
    const [back, ...rest] = fromCsv('\uFEFF' + toCsv([run]));
    expect(rest).toEqual([]);
    expect(back).toMatchObject({ id: run.id, label: run.label, catatan: run.catatan, status: 'selesai' });
    expect(back.rows).toEqual([{ at: 1500, phase: 'baseline', pump: 'OFF', values }]);
  });

  it('keeps runs apart and refuses other files', () => {
    expect(fromCsv(toCsv([run, { ...run, id: 'dua' }])).map((r) => r.id)).toEqual([run.id, 'dua']);
    expect(() => fromCsv('nama,umur\nA,1\n')).toThrow('bukan CSV rekaman EFuel');
    expect(() => fromCsv(toCsv([]))).toThrow('tidak berisi data');
  });
});
