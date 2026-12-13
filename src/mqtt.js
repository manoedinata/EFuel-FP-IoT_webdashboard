// MQTT through the server's bridge (api/mqtt.ts): the same request and reply lines as the serial
// port. Only the server knows the broker login; this browser needs the dashboard login.
// Contract: "MQTT" in the firmware repo's contracts/UART-Command.md.

// A function ends at its max duration (300 s on Hobby), so a fresh socket takes over before that.
const ROTATE_MS = 240000;
const RETRY_MS = 2000;

function bridgeUrl() {
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/mqtt`;
}

/** Opens one socket; resolves with it and its topic once the server has subscribed. */
function dial(handlers) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(bridgeUrl());
    let error = '';
    ws.onmessage = (event) => {
      const message = JSON.parse(event.data);
      if (message.error) error = message.error;
      else if (message.ready) resolve({ ws, ...message });
      else handlers(ws, message);
    };
    ws.onclose = () => reject(new Error(error || 'server MQTT tidak bisa dihubungi'));
  });
}

/**
 * Connects to the board through the bridge. Returns `{ topic, write, close }`. `onLine` gets one
 * reply line. `onStatus(up)` says whether the board can be reached: its status topic, or false
 * when our own connection drops; this then reconnects by itself. `onTick` fires twice a second,
 * like the serial heartbeat that MQTT lacks. `onClose` fires once after `close()`.
 */
export async function openMqtt(on) {
  let current = null; // the socket whose messages count
  let closed = false;
  let rotation = null;
  let retry = null;
  let lastUp = null;

  function handle(ws, message) {
    if (ws !== current) return; // the old socket, while a new one takes over
    if ('line' in message) on.onLine(message.line);
    if ('up' in message && message.up !== lastUp) {
      lastUp = message.up;
      on.onStatus(message.up);
    }
  }

  /** Swaps in a new socket. The old one is closed only once the new one is subscribed. */
  async function attach() {
    const { ws, topic, up } = await dial(handle);
    if (closed) return ws.close();
    const old = current;
    current = ws;
    old?.close();
    if (up !== undefined) handle(ws, { up });
    ws.addEventListener('close', () => {
      if (ws !== current || closed) return;
      current = null;
      if (lastUp !== false) on.onStatus((lastUp = false));
      reconnect();
    });
    clearTimeout(rotation);
    rotation = setTimeout(() => attach().catch(reconnect), ROTATE_MS);
    return topic;
  }

  function reconnect() {
    clearTimeout(retry);
    if (!closed && !current) retry = setTimeout(() => attach().catch(reconnect), RETRY_MS);
  }

  const topic = await attach();

  // In a worker, because a background tab slows the page's own timers down.
  const script = URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 500)']));
  const ticker = new Worker(script);
  ticker.onmessage = on.onTick;

  return {
    topic,
    /** Only while connected: the bridge must not resend a `PUMP ON`. */
    async write(text) {
      if (current?.readyState !== WebSocket.OPEN) throw new Error('koneksi ke server MQTT terputus');
      current.send(text.trim());
    },
    async close() {
      closed = true;
      clearTimeout(rotation);
      clearTimeout(retry);
      ticker.terminate();
      URL.revokeObjectURL(script);
      current?.close();
      current = null;
      on.onClose(null);
    },
  };
}
