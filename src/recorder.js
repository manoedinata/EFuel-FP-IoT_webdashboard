// Records labelled sensor runs. Module state, so a run survives changing page.
import { reactive, toRaw } from 'vue';
import { SENSORS, state, setPump, startSampling, stopSampling } from './store.js';

// How much longer than the sample phase the board itself lets the pump run. Our own
// PUMP OFF comes first; this only matters when the tab or the cable is gone.
const PUMP_MARGIN_S = 5;
export const MAX_AUTO_S = 600 - PUMP_MARGIN_S; // the board takes at most 600

export const PHASES = ['baseline', 'sampel', 'bilas'];

export const rec = reactive({
  form: { label: '', operator: '', suhu: '', kelembapan: '', catatan: '', auto: false },
  seconds: { baseline: 60, sampel: 120, bilas: 180 },
  starting: false,
  run: null, // the one being recorded
  runs: [], // the saved ones, newest first
  now: 0,
  error: '',
  noApi: false, // `npm run dev` serves the page only: runs stay in this browser
});

let clock = null;
let switching = false; // a PUMP request of this run awaits its ack
let pumpMayBeOn = false;

/** The phases this run goes through: sampel and bilas are skipped when set to 0 seconds. */
export function phasesOf(run) {
  return PHASES.filter((name) => name === 'baseline' || run.seconds[name] > 0);
}

/** The phase after the current one; undefined in the last, which ends the run by itself. */
export function phaseAfter(run) {
  const phases = phasesOf(run);
  return phases[phases.indexOf(run.phase) + 1];
}

/**
 * How far the run is through its planned time, 0 to 1. A phase that runs over its
 * seconds (a manual baseline) counts as full, not more.
 */
export function progressOf(run, now) {
  const phases = phasesOf(run);
  const total = phases.reduce((sum, name) => sum + run.seconds[name], 0);
  if (!total) return 0;
  let done = 0;
  for (const name of phases) {
    if (name === run.phase) {
      done += Math.min(run.seconds[name], Math.max(0, (now - run.phaseAt[name]) / 1000));
      break;
    }
    done += run.seconds[name];
  }
  return done / total;
}

/** Adds to the shown error: a later failure must not hide one about the pump. */
function fail(message) {
  if (!rec.error.includes(message)) rec.error = [rec.error, message].filter(Boolean).join(' ');
}

const pad = (n, width = 2) => String(n).padStart(width, '0');

/** Local time with its UTC offset, e.g. `2026-12-10T14:30:05.123+07:00`. */
export function localIso(at) {
  const d = new Date(at);
  const offset = -d.getTimezoneOffset();
  const abs = Math.abs(offset);
  const local = new Date(at + offset * 60000).toISOString().slice(0, -1);
  return `${local}${offset < 0 ? '-' : '+'}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

export async function start() {
  if (rec.run || rec.starting || state.link !== 'online') return;
  rec.error = '';
  pumpMayBeOn = false;
  if (rec.form.auto) {
    // Baseline must not begin with the pump running.
    rec.starting = true;
    const ok = await pumpOff();
    rec.starting = false;
    if (!ok || state.link !== 'online') return;
  }
  const at = Date.now();
  rec.now = at;
  rec.run = {
    id: localIso(at).slice(0, 19).replace(/[-:]/g, '').replace('T', '-'),
    ...rec.form,
    status: 'terputus', // until it finishes, so a reload leaves it marked correctly
    startedAt: at,
    phase: 'baseline',
    phaseAt: { baseline: at },
    seconds: { ...rec.seconds },
    failures: 0,
    rows: [],
  };
  startSampling({ tick, row: addRow, leave: () => finish('terputus'), lost });
  clock = setInterval(tick, 1000); // keeps the page's clock going if the board falls silent
  save();
}

/**
 * Moves on to the next phase. Called at the operator's click, or at the pump's
 * ack in automatic mode, so it marks the real event.
 */
export function nextPhase() {
  const next = rec.run && phaseAfter(rec.run);
  if (!next) return;
  rec.run.phase = next;
  rec.run.phaseAt[next] = rec.now = Date.now();
  save();
}

function tick() {
  rec.now = Date.now();
  const { run } = rec;
  if (!run || rec.now - run.phaseAt[run.phase] < run.seconds[run.phase] * 1000) return;
  if (!phaseAfter(run)) finish('selesai');
  else if (run.auto) switchPump();
}

/** Automatic mode: the pump starts with sampel and stops with bilas, once the board acks. */
async function switchPump() {
  if (switching) return; // ticks keep coming while the ack is pending
  const { run } = rec;
  const on = phaseAfter(run) === 'sampel';
  if (!on && run.phase !== 'sampel') return nextPhase(); // sampel is skipped: no pump to switch
  switching = true;
  if (on) pumpMayBeOn = true; // even if the ack never comes
  const ok = await (on ? setPump(true, run.seconds.sampel + PUMP_MARGIN_S) : setPump(false));
  switching = false;
  if (rec.run !== run) return; // ended meanwhile, and that sent its own PUMP OFF
  if (ok) {
    if (!on) pumpMayBeOn = false;
    nextPhase();
    return;
  }
  fail(`Pompa gagal ${on ? 'dinyalakan' : 'dimatikan'}: ${state.error}.`);
  if (on && state.error.includes('menolak')) fail('Firmware board mungkin perlu diperbarui.');
  finish('terputus');
}

async function pumpOff() {
  const ok = await setPump(false);
  if (ok) pumpMayBeOn = false;
  else fail(`PUMP OFF gagal: ${state.error}. Pastikan pompa mati.`);
  return ok;
}

/** The port is gone, or the board rebooted, which turns the pump off. */
function lost(rebooted) {
  if (pumpMayBeOn && !rebooted) {
    fail('Koneksi terputus saat pompa mungkin menyala. Pastikan pompa mati.');
  }
  finish('terputus', false);
}

function addRow(at, values) {
  const { run } = rec;
  run.rows.push({ at, phase: run.phase, pump: state.pump, values });
  run.failures += SENSORS.filter((name) => !values[name]).length;
  save();
}

/** Resolves once the pump is off, if this run may have left it on. */
export async function finish(status, canSend = true) {
  if (!rec.run) return;
  const { auto } = rec.run;
  stopSampling();
  clearInterval(clock);
  rec.run.status = status;
  save();
  const run = rec.run;
  rec.runs.unshift(run);
  rec.run = null;
  upload(run);
  // state.pump too: someone may have switched it by hand during the run.
  if (auto && canSend && (pumpMayBeOn || state.pump === 'ON')) await pumpOff();
  pumpMayBeOn = false;
}

// ---- IndexedDB ----

let opened = null;

function database() {
  opened ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('efuel', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('runs', { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return opened;
}

/** Resolves once the transaction is committed, not only once the request succeeded. */
async function withRuns(mode, act) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('runs', mode);
    const req = act(tx.objectStore('runs'));
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = () => reject(tx.error);
  });
}

async function save() {
  const run = toRaw(rec.run); // a Vue proxy cannot be cloned into the database
  try {
    await withRuns('readwrite', (store) => store.put(run));
  } catch (err) {
    fail(`Rekaman gagal disimpan di browser: ${err.message}`);
  }
}

let loaded = false;

export async function loadRuns() {
  if (loaded) return;
  loaded = true;
  let local = [];
  try {
    local = (await withRuns('readonly', (store) => store.getAll())).filter(
      (run) => run.id !== rec.run?.id,
    );
  } catch (err) {
    fail(`Daftar rekaman gagal dibaca dari browser: ${err.message}`);
  }
  // Runs the database missed: a failed upload, or a reload in the middle of a run.
  for (const run of local) await upload(run, false);
  try {
    const stored = await api('GET');
    const ids = new Set(stored.map((run) => run.id));
    rec.runs = [...stored, ...local.filter((run) => !ids.has(run.id))].sort((a, b) =>
      b.id.localeCompare(a.id),
    );
  } catch (err) {
    loaded = false;
    rec.runs = local.reverse();
    if (!(err instanceof NoApi)) fail(`Daftar rekaman gagal dibaca dari database: ${err.message}`);
  }
}

export async function removeRun(id) {
  try {
    await api('DELETE', id).catch((err) => {
      if (!(err instanceof NoApi)) throw err; // without a database there is only the browser's copy
    });
    await withRuns('readwrite', (store) => store.delete(id));
    rec.runs = rec.runs.filter((run) => run.id !== id);
  } catch (err) {
    fail(`Rekaman gagal dihapus: ${err.message}`);
  }
}

// ---- Database (api/runs.ts) ----

class NoApi extends Error {}

async function api(method, id, body) {
  const res = await fetch(`/api/runs${id ? `?id=${encodeURIComponent(id)}` : ''}`, {
    method,
    headers: body && { 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  if (!res.headers.get('content-type')?.includes('application/json')) {
    rec.noApi = true;
    throw new NoApi('server /api tidak tersedia');
  }
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

/** A finished run goes to the database, then leaves the browser's copy. */
async function upload(run, report = true) {
  try {
    await api('POST', null, toRaw(run));
    run.stored = true;
    await withRuns('readwrite', (store) => store.delete(run.id));
  } catch (err) {
    if (report && !(err instanceof NoApi)) fail(`Rekaman ${run.id} belum masuk database (${err.message}); dicoba lagi saat halaman dibuka.`);
  }
}

/** The list from the database leaves the readings out; this fetches them once. */
export async function withRows(run) {
  if (!run.rows) {
    try {
      run.rows = (await api('GET', run.id)).rows;
    } catch (err) {
      fail(`Data rekaman ${run.id} gagal dibaca: ${err.message}`);
    }
  }
  return run;
}

export const rowCount = (run) => run.rows?.length ?? run.rowCount ?? 0;

// ---- CSV ----

function cell(value) {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(runs) {
  const head = [
    'run_id', 'label', 'operator', 'suhu_c', 'kelembapan', 'catatan', 'status',
    'fase', 'waktu', 't_detik',
    ...SENSORS.flatMap((name) => [`${name.toLowerCase()}_raw`, `${name.toLowerCase()}_volt`]),
    'pompa',
  ];
  const lines = runs.flatMap((run) =>
    run.rows.map((row) => [
      run.id, run.label, run.operator, run.suhu, run.kelembapan, run.catatan, run.status,
      row.phase, localIso(row.at), ((row.at - run.startedAt) / 1000).toFixed(1),
      ...SENSORS.flatMap((name) => {
        const v = row.values[name];
        return [v?.raw, v?.volts.toFixed(3)];
      }),
      row.pump,
    ]),
  );
  return [head, ...lines].map((line) => line.map(cell).join(',') + '\r\n').join('');
}
