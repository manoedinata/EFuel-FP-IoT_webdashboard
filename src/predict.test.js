import { describe, expect, it } from 'vitest';
import { MIN_S, predict, wasTrainedOn } from './predict.js';

const AIR = [1.2, 0.1, 0.27, 2.1]; // MQ2, MQ3, MQ5, MQ6 at rest

function run(sampel, seconds = 60) {
  const row = (phase, t, [mq2, mq3, mq5, mq6]) => ({
    at: t * 1000,
    phase,
    values: { MQ2: { volts: mq2 }, MQ3: { volts: mq3 }, MQ5: { volts: mq5 }, MQ6: { volts: mq6 }, MQ135: null },
  });
  const rows = [];
  for (let t = 1; t < 60; t++) rows.push(row('baseline', t, AIR));
  for (let t = 0; t < seconds; t++) rows.push(row('sampel', 61 + t, sampel));
  return { id: 'uji', startedAt: 0, rows };
}

describe('predict', () => {
  it('names the three kinds of sample by how far the sensors rise', () => {
    expect(predict(run([1.5, 0.12, 0.3, 2.2])).kelas).toBe('air_murni');
    expect(predict(run([4.35, 1.05, 4.0, 4.25])).kelas).toBe('asli');
    expect(predict(run([3.5, 0.69, 1.33, 3.24])).kelas).toBe('oplosan');
  });

  it('gives votes that add up to 1, highest first', () => {
    const { votes, kelas } = predict(run([3.5, 0.69, 1.33, 3.24]));
    expect(votes.reduce((sum, v) => sum + v.share, 0)).toBeCloseTo(1);
    expect(votes[0].kelas).toBe(kelas);
    expect(votes[0].share).toBeGreaterThanOrEqual(votes[1].share);
  });

  it('waits for enough of the sampel phase', () => {
    expect(predict(run([4.35, 1.05, 4.0, 4.25], 0))).toEqual({ seconds: 0, missing: 'sampel' });
    expect(predict(run([4.35, 1.05, 4.0, 4.25], MIN_S - 5)).missing).toBe('sampel');
    expect(predict(run([4.35, 1.05, 4.0, 4.25], MIN_S)).kelas).toBe('asli');
  });

  it('skips failed reads and says when there is no baseline', () => {
    const broken = run([4.35, 1.05, 4.0, 4.25]);
    broken.rows[70].values.MQ5 = null;
    expect(predict(broken).kelas).toBe('asli');
    broken.rows = broken.rows.filter((row) => row.phase !== 'baseline');
    expect(predict(broken).missing).toBe('baseline');
  });

  it('knows the runs it was trained on', () => {
    expect(wasTrainedOn({ id: '20261216-204420' })).toBe(true);
    expect(wasTrainedOn({ id: 'uji' })).toBe(false);
  });
});
