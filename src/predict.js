// Guesses what was in the glass from a recorded run, with the random forest in model.json.
// `ml/train.py` of the firmware repo trains that file. The feature math here must match its
// `features()`, so change both together.
import MODEL from './model.json';

export const CLASSES = {
  air_murni: 'Air murni',
  asli: 'Bensin',
  oplosan: 'Campuran bensin + air',
};
export const MODEL_SENSORS = MODEL.sensors.map((name) => name.toUpperCase());
export const SAMPEL_S = MODEL.sampel; // the model reads this much of the sampel phase
export const MIN_S = 30; // the sensors are still climbing before this: no guess yet

const mean = (list) => list.reduce((sum, v) => sum + v, 0) / list.length;

/** Whether the model learned from this run, so that its guess proves nothing. */
export const wasTrainedOn = (run) => MODEL.trained.includes(run.id);

function vote(features) {
  const share = MODEL.classes.map(() => 0);
  for (const tree of MODEL.trees) {
    let node = 0;
    while (tree.l[node] !== -1) {
      // scikit-learn compares in 32-bit floats.
      const left = Math.fround(features[tree.f[node]]) <= tree.t[node];
      node = left ? tree.l[node] : tree.r[node];
    }
    tree.v[node].forEach((v, i) => (share[i] += v / MODEL.trees.length));
  }
  return share;
}

/**
 * `{ seconds, missing }` while there is too little to go on (`missing` names the phase),
 * else also `{ kelas, votes, sensors }`, with the votes highest first.
 */
export function predict(run) {
  const rows = run.rows
    .filter((row) => MODEL_SENSORS.every((name) => row.values[name]))
    .map((row) => ({
      phase: row.phase,
      t: Number(((row.at - run.startedAt) / 1000).toFixed(1)), // as in the CSVs it was trained on
      volts: MODEL_SENSORS.map((name) => row.values[name].volts),
    }));
  const baseline = rows.filter((row) => row.phase === 'baseline');
  let sampel = rows.filter((row) => row.phase === 'sampel');
  if (!baseline.length) return { seconds: 0, missing: 'baseline' };
  if (!sampel.length) return { seconds: 0, missing: 'sampel' };

  const start = sampel[0].t;
  sampel = sampel.filter((row) => row.t - start < MODEL.sampel);
  const seconds = sampel.at(-1).t - start;
  if (seconds < MIN_S - 1) return { seconds, missing: 'sampel' };

  const tail = baseline.filter((row) => row.t >= baseline.at(-1).t - MODEL.tail);
  const base = MODEL_SENSORS.map((_, i) => mean(tail.map((row) => row.volts[i])));
  const windows = {};
  for (const row of sampel) (windows[Math.floor((row.t - start) / MODEL.window)] ??= []).push(row);
  const shares = Object.values(windows).map((group) => {
    const delta = base.map((b, i) => mean(group.map((row) => row.volts[i])) - b);
    const total = delta.reduce((sum, v) => sum + Math.abs(v), 0) || 1;
    return vote([...delta, ...delta.map((v) => v / total)]);
  });
  const votes = MODEL.classes
    .map((kelas, i) => ({ kelas, share: mean(shares.map((share) => share[i])) }))
    .sort((a, b) => b.share - a.share);
  return {
    seconds,
    kelas: votes[0].kelas,
    votes,
    sensors: MODEL_SENSORS.map((name, i) => ({
      name,
      baseline: base[i],
      sampel: mean(sampel.map((row) => row.volts[i])),
    })),
  };
}
