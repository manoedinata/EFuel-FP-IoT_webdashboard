// Checks a run sent by the browser and maps it to and from the database rows.
// Kept apart from api/runs.ts so it can be tested without a database.

export class BadRun extends Error {}

const MAX_ROWS = 20000; // 5.5 h at 1 Hz; the request body caps out near 4.5 MB first anyway

function text(value: unknown, field: string, max = 2000): string {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string' || value.length > max) throw new BadRun(`${field} tidak valid`);
  return value;
}

function count(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new BadRun(`${field} tidak valid`);
  return value;
}

/** The form's optional number inputs give '' when empty. */
function optional(value: unknown, field: string): number | null {
  if (value === '' || value === null || value === undefined) return null;
  const n = Number(value);
  if (!Number.isFinite(n)) throw new BadRun(`${field} tidak valid`);
  return n;
}

function numbers(value: unknown, field: string): Record<string, number> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new BadRun(`${field} tidak valid`);
  for (const v of Object.values(value)) count(v, field);
  return value as Record<string, number>;
}

/** Sensor name -> { raw, volts }, or null for a failed read. */
function values(value: unknown): Record<string, { raw: number; volts: number } | null> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new BadRun('values tidak valid');
  const out: Record<string, { raw: number; volts: number } | null> = {};
  for (const [name, v] of Object.entries(value)) {
    text(name, 'sensor', 20);
    out[name] = v === null ? null : { raw: count(v?.raw, 'raw'), volts: count(v?.volts, 'volts') };
  }
  return out;
}

export function parseRun(body: any) {
  if (!body || typeof body !== 'object') throw new BadRun('Body bukan rekaman');
  const id = text(body.id, 'id', 40);
  if (!/^\d{8}-\d{6}$/.test(id)) throw new BadRun('id tidak valid');
  const status = text(body.status, 'status', 20);
  if (status !== 'selesai' && status !== 'terputus') throw new BadRun('status tidak valid');
  if (!Array.isArray(body.rows) || body.rows.length > MAX_ROWS) throw new BadRun('rows tidak valid');
  return {
    run: {
      id,
      label: text(body.label, 'label', 200),
      operator: text(body.operator, 'operator', 200),
      suhu: optional(body.suhu, 'suhu'),
      kelembapan: optional(body.kelembapan, 'kelembapan'),
      catatan: text(body.catatan, 'catatan'),
      auto: body.auto === true,
      status,
      startedAt: new Date(count(body.startedAt, 'startedAt')),
      phaseAt: numbers(body.phaseAt, 'phaseAt'),
      seconds: numbers(body.seconds, 'seconds'),
      failures: count(body.failures ?? 0, 'failures'),
    },
    readings: body.rows.map((row: any) => ({
      runId: id,
      at: new Date(count(row?.at, 'at')),
      phase: text(row.phase, 'phase', 20),
      pump: row.pump ? text(row.pump, 'pump', 10) : null,
      values: values(row.values),
    })),
  };
}

/** The shape src/recorder.js keeps in memory: times as epoch ms. */
export function toClient(run: any) {
  const { readings, _count, startedAt, ...rest } = run;
  return {
    ...rest,
    suhu: run.suhu ?? '',
    kelembapan: run.kelembapan ?? '',
    startedAt: startedAt.getTime(),
    stored: true,
    rowCount: _count?.readings ?? readings?.length ?? 0,
    ...(readings && {
      rows: readings.map((r: any) => ({ at: r.at.getTime(), phase: r.phase, pump: r.pump, values: r.values })),
    }),
  };
}
