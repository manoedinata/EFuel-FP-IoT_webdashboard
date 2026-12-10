// How a state is worded and coloured, for the pages that show the same one.

export const LINK = {
  offline: { label: 'Terputus', css: 'text-bg-secondary' },
  opening: { label: 'Membuka…', css: 'text-bg-warning' },
  online: { label: 'Terhubung', css: 'text-bg-success' },
  stale: { label: 'Tidak merespons', css: 'text-bg-danger' },
};

export const WIFI = {
  CONNECTED: { label: 'Terhubung', css: 'text-bg-success' },
  CONNECTING: { label: 'Menghubungkan…', css: 'text-bg-warning' },
  DISCONNECTED: { label: 'Terputus', css: 'text-bg-danger' },
  OFF: { label: 'Mati', css: 'text-bg-secondary' },
  NO_SAVED: { label: 'Belum ada jaringan', css: 'text-bg-secondary' },
  UNKNOWN: { label: 'Tidak diketahui', css: 'text-bg-secondary' },
};

export const PUMP = {
  ON: { label: 'Menyala', css: 'text-bg-success' },
  OFF: { label: 'Mati', css: 'text-bg-secondary' },
  UNKNOWN: { label: 'Tidak diketahui', css: 'text-bg-secondary' },
};

export const PHASE = { baseline: 'Baseline', sampel: 'Sampel', bilas: 'Bilas' };

/** `hh:mm:ss`, or '' when unknown. */
export function uptime(ms) {
  if (ms === null) return '';
  const total = Math.floor(ms / 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(Math.floor(total / 3600))}:${pad(Math.floor(total / 60) % 60)}:${pad(total % 60)}`;
}
