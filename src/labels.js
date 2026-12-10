// How a state is worded and coloured, for the pages that show the same one.

export const LINK = {
  offline: { label: 'Disconnected', css: 'text-bg-secondary' },
  opening: { label: 'Opening…', css: 'text-bg-warning' },
  online: { label: 'Live', css: 'text-bg-success' },
  stale: { label: 'No heartbeat', css: 'text-bg-danger' },
};

export const WIFI = {
  CONNECTED: { label: 'Connected', css: 'text-bg-success' },
  CONNECTING: { label: 'Connecting…', css: 'text-bg-warning' },
  DISCONNECTED: { label: 'Disconnected', css: 'text-bg-danger' },
  OFF: { label: 'Off', css: 'text-bg-secondary' },
  NO_SAVED: { label: 'No saved network', css: 'text-bg-secondary' },
  UNKNOWN: { label: 'Unknown', css: 'text-bg-secondary' },
};

export const PUMP = {
  ON: { label: 'On', css: 'text-bg-success' },
  OFF: { label: 'Off', css: 'text-bg-secondary' },
  UNKNOWN: { label: 'Unknown', css: 'text-bg-secondary' },
};

export const PHASE = { baseline: 'Baseline', sampel: 'Sampel', bilas: 'Bilas' };

/** `hh:mm:ss`, or '' when unknown. */
export function uptime(ms) {
  if (ms === null) return '';
  const total = Math.floor(ms / 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(Math.floor(total / 3600))}:${pad(Math.floor(total / 60) % 60)}:${pad(total % 60)}`;
}
