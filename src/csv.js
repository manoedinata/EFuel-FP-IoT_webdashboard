// Reads back the CSV that `toCsv` in recorder.js writes.
import { SENSORS } from './store.js';

function parse(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') cell += text[i++];
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n') {
      rows.push([...row, cell.replace(/\r$/, '')]);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell || row.length) rows.push([...row, cell]);
  return rows;
}

/** The runs in a CSV, in the shape the recorder keeps them. Throws when it is another file. */
export function fromCsv(text) {
  const [head = [], ...lines] = parse(text.replace(/^\uFEFF/, ''));
  if (!['run_id', 'fase', 't_detik', 'mq2_volt'].every((name) => head.includes(name))) {
    throw new Error('Ini bukan CSV rekaman EFuel. Pakai file dari tombol Unduh CSV di Akuisisi data.');
  }
  const runs = new Map();
  for (const line of lines) {
    if (line.length !== head.length) continue; // a blank or cut-off last line
    const at = Object.fromEntries(head.map((name, i) => [name, line[i]]));
    if (!runs.has(at.run_id)) {
      runs.set(at.run_id, {
        id: at.run_id, label: at.label, catatan: at.catatan, status: at.status, startedAt: 0, rows: [],
      });
    }
    runs.get(at.run_id).rows.push({
      at: Number(at.t_detik) * 1000,
      phase: at.fase,
      pump: at.pompa,
      values: Object.fromEntries(
        SENSORS.map((name) => {
          const volts = at[`${name.toLowerCase()}_volt`];
          return [name, volts ? { raw: Number(at[`${name.toLowerCase()}_raw`]), volts: Number(volts) } : null];
        }),
      ),
    });
  }
  if (!runs.size) throw new Error('CSV ini tidak berisi data. Pilih file lain.');
  return [...runs.values()];
}
