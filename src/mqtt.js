// MQTT over WebSocket: the same request and reply lines as the serial port, through a broker.
// Contract: "MQTT" in the firmware repo's contracts/UART-Command.md.

/** A login the broker refused: codes 4 and 5 of MQTT 3.1.1. */
function explain(err) {
  return [4, 5].includes(err.code)
    ? new Error('broker menolak login; periksa username dan kata sandi')
    : new Error(`broker tidak bisa dihubungi (${err.message})`);
}

/**
 * Connects to the broker at `url` and follows the board under `topic`. Returns
 * `{ write, close }`. `onLine` gets one reply line. `onStatus(up)` says whether the board
 * can be reached: the retained status topic, or false when our own connection drops; the
 * client then reconnects by itself. `onTick` fires twice a second, like the serial
 * heartbeat that MQTT lacks. `onClose` fires once after `close()`.
 */
export async function openMqtt({ url, topic, username, password, ...on }) {
  const { default: mqtt } = await import('mqtt'); // large, and serial does not need it
  const client = mqtt.connect(url, {
    username,
    password,
    keepalive: 10, // notice a dead link soon: a request written to it may still arrive late
    connectTimeout: 10000,
    reconnectPeriod: 2000,
    queueQoSZero: false, // a request must never go out later, after a reconnect
  });
  client.on('error', () => {}); // without a listener it would throw
  client.on('message', (name, payload) => {
    const text = payload.toString();
    if (name === `${topic}/out`) on.onLine(text);
    else if (name === `${topic}/status`) on.onStatus(text === 'online');
  });
  try {
    await new Promise((resolve, reject) => {
      client.once('connect', resolve);
      client.once('error', reject);
      client.once('close', () => reject(new Error('koneksi ditolak')));
    });
    await client.subscribeAsync([`${topic}/out`, `${topic}/status`]);
  } catch (err) {
    client.end(true);
    throw explain(err);
  }
  client.on('close', () => on.onStatus(false));

  // In a worker, because a background tab slows the page's own timers down.
  const script = URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 500)']));
  const ticker = new Worker(script);
  ticker.onmessage = on.onTick;

  return {
    /** QoS 0 and only while connected: the client must not resend a `PUMP ON`. */
    async write(text) {
      if (!client.connected) throw new Error('koneksi ke broker terputus');
      client.publish(`${topic}/cmd`, text.trim(), { qos: 0, retain: false });
    },
    async close() {
      ticker.terminate();
      URL.revokeObjectURL(script);
      client.removeAllListeners('message').removeAllListeners('close');
      await client.endAsync().catch(() => {});
      on.onClose(null);
    },
  };
}
