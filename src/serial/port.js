// Web Serial transport. Chromium only; Firefox and Safari have no navigator.serial.

export function isSupported() {
  return typeof navigator !== 'undefined' && 'serial' in navigator;
}

/** Ports this origin may already open: the user picked them in an earlier visit. */
export async function grantedPorts() {
  return isSupported() ? navigator.serial.getPorts() : [];
}

/**
 * Opens a port and reads lines until `close()` or unplug. Without `port` the user
 * is asked to pick one, which needs a click; a port from `grantedPorts()` opens
 * without asking. Returns `{ write, close, info }`. `onLine` gets one line without
 * its line end, `onClose(err)` fires once when reading stops.
 */
export async function openPort({ onLine, onClose, port: granted = null }) {
  // No filters: clone boards enumerate under their bridge chip's vendor id,
  // and a filter would hide them from the picker.
  const port = granted ?? (await navigator.serial.requestPort());
  await port.open({ baudRate: 115200 });

  const decoder = new TextDecoderStream();
  const abort = new AbortController();
  const piped = port.readable
    .pipeTo(decoder.writable, { signal: abort.signal })
    .catch(() => {});
  const reader = decoder.readable.getReader();
  const writer = port.writable.getWriter();
  const encoder = new TextEncoder();
  let closing = false;

  (async () => {
    let buffer = '';
    let err = null;
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const parts = buffer.split(/\r\n|\r|\n/);
        buffer = parts.pop();
        for (const part of parts) onLine(part);
      }
    } catch (e) {
      err = e;
    }
    onClose(closing ? null : err || new Error('port serial tertutup'));
  })();

  return {
    info: port.getInfo(),

    write(text) {
      return writer.write(encoder.encode(text));
    },
    async close() {
      closing = true;
      await reader.cancel().catch(() => {});
      abort.abort();
      await piped;
      await writer.close().catch(() => {});
      writer.releaseLock();
      await port.close().catch(() => {});
    },
  };
}
