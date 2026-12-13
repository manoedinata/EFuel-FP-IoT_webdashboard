// MQTT bridge: the browser talks to this WebSocket, and only the server knows the broker login
// (MQTT_URL, MQTT_USERNAME, MQTT_PASSWORD, MQTT_TOPIC). Contract: "MQTT" in the firmware repo's
// contracts/UART-Command.md.
//   to the browser:   { ready, topic, up? } once subscribed, { line } per reply line, { up } per
//                     board status, { error } before closing
//   from the browser: one request line, published to <topic>/cmd
import { upgradeWebSocket } from '@vercel/functions';
import mqtt from 'mqtt';
import type { WebSocket } from 'ws';
import { authed } from './_auth.js';

const TOPIC = process.env.MQTT_TOPIC || 'efuel/board1';
const MAX_LINE = 256;

/** A login the broker refused: codes 4 and 5 of MQTT 3.1.1. */
function explain(err: any) {
  return [4, 5].includes(err.code)
    ? 'broker menolak login server; periksa MQTT_USERNAME dan MQTT_PASSWORD'
    : `broker tidak bisa dihubungi (${err.message})`;
}

function bridge(ws: WebSocket) {
  const send = (message: object) => ws.readyState === ws.OPEN && ws.send(JSON.stringify(message));
  const client = mqtt.connect(process.env.MQTT_URL!, {
    username: process.env.MQTT_USERNAME,
    password: process.env.MQTT_PASSWORD,
    keepalive: 10, // notice a dead link soon: a request written to it may still arrive late
    connectTimeout: 10000,
    reconnectPeriod: 2000,
    queueQoSZero: false, // a request must never go out later, after a reconnect
  });
  let ready = false;
  let up: boolean | undefined; // the retained status can land before the SUBACK
  client.on('error', (err) => {
    if (ready) return; // the client reconnects by itself
    send({ error: explain(err) });
    ws.close();
  });
  client.on('message', (name, payload) => {
    const text = payload.toString();
    if (name === `${TOPIC}/out`) send({ line: text });
    else if (name === `${TOPIC}/status`) {
      up = text === 'online';
      if (ready) send({ up });
    }
  });
  client.on('connect', async () => {
    try {
      await client.subscribeAsync([`${TOPIC}/out`, `${TOPIC}/status`]);
    } catch (err: any) {
      send({ error: explain(err) });
      return ws.close();
    }
    if (!ready) send({ ready: true, topic: TOPIC, up });
    ready = true;
  });
  client.on('close', () => ready && send({ up: false }));
  ws.on('message', (data) => {
    const line = String(data).trim();
    // QoS 0 and only while connected: a `PUMP ON` must never go out again later.
    if (client.connected && line && line.length <= MAX_LINE && !/[\r\n]/.test(line)) {
      client.publish(`${TOPIC}/cmd`, line, { qos: 0, retain: false });
    }
  });
  ws.on('close', () => client.end(true));
}

export async function GET(request: Request) {
  // SameSite=Strict keeps the cookie off cross-site sockets; the Origin check says so twice.
  const origin = request.headers.get('origin');
  if (!origin || new URL(origin).host !== new URL(request.url).host || !authed(request.headers.get('cookie'))) {
    return Response.json({ error: 'Login diperlukan' }, { status: 401 });
  }
  if (!process.env.MQTT_URL) return Response.json({ error: 'MQTT_URL belum diatur' }, { status: 500 });
  return upgradeWebSocket(bridge);
}
