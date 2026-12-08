import { reactive } from 'vue';
import { openPort, isSupported } from './serial/port.js';
import { createRequester, parseLine, encode } from './serial/protocol.js';

const LOG_LIMIT = 500;
const BEAT_TIMEOUT_MS = 1500; // 3 missed beats
const OPEN_SETTLE_MS = 2000; // opening the port can reset the board
const POLL_MS = 1000; // the board pushes no WiFi state, so ask for it

const BLANK_WIFI = { status: 'UNKNOWN', ip: '', mac: '', reason: '', saveFail: false };

export const state = reactive({
  supported: isSupported(),
  link: 'offline', // offline | opening | online | stale
  error: '',
  uptimeMs: null,
  wifi: { ...BLANK_WIFI },
  log: [],
});

let link = null; // { write, close }
let requester = null;
let watchdog = null;
let poller = null;
let lastBeatAt = 0;

function log(dir, text) {
  state.log.push({ dir, text, at: new Date() });
  if (state.log.length > LOG_LIMIT) state.log.splice(0, state.log.length - LOG_LIMIT);
}

/** `EVENT WIFI_CONNECT <status> [fields]`, the reply to `ACTION_RESP WIFI_CONNECT`. */
function applyWifi(tokens) {
  const w = state.wifi;
  const status = tokens[2];
  w.status = status;
  w.ip = status === 'CONNECTED' ? tokens[3] || '' : '';
  w.mac = status === 'CONNECTED' ? tokens[4] || '' : '';
  w.reason = status === 'DISCONNECTED' ? tokens[3] || '' : '';
  // The trailing token stays on the line until the next WIFI_CONNECT.
  w.saveFail = tokens.includes('SAVE_FAIL');
}

function onHeartbeat(uptimeMs) {
  lastBeatAt = Date.now();
  const previous = state.uptimeMs;
  state.uptimeMs = uptimeMs;
  if (state.link === 'stale') state.link = 'online';
  // A smaller uptime means the board rebooted, so any query in flight is lost.
  if (previous !== null && uptimeMs < previous) {
    requester?.reset('the board rebooted');
    Object.assign(state.wifi, BLANK_WIFI);
    refreshWifi();
  }
}

function onLine(raw) {
  const line = parseLine(raw);
  if (!line) return;
  const { kind, tokens } = line;
  if (kind === 'ack') {
    log('rx', raw);
    requester?.handleAck(tokens);
    return;
  }
  if (kind !== 'event') {
    log('rx', raw);
    return;
  }
  // Heartbeats arrive twice a second and polling answers once; both would push
  // every hand-typed line out of the log.
  if (tokens[1] === 'HEARTBEAT') {
    onHeartbeat(Number(tokens[2]));
    return;
  }
  if (tokens[1] !== 'WIFI_CONNECT') log('rx', raw);
  if (tokens[1] === 'WIFI_CONNECT') applyWifi(tokens);
  requester?.handleEvent(tokens);
}

function onClose(err) {
  if (watchdog) clearInterval(watchdog);
  if (poller) clearInterval(poller);
  watchdog = null;
  poller = null;
  requester?.reset('the port was closed');
  requester = null;
  link = null;
  state.link = 'offline';
  state.uptimeMs = null;
  Object.assign(state.wifi, BLANK_WIFI);
  if (err) state.error = err.message;
}

/** Sends one line and waits for its `ACTION_ACK`, which is all the board promises. */
async function command(line) {
  if (!requester) {
    state.error = 'not connected';
    return;
  }
  log('tx', line);
  const tokens = line.split(/ +/);
  try {
    // ACTION_RESP is answered with an EVENT line, every other request with an ack.
    await (tokens.length === 2 && tokens[0] === 'ACTION_RESP'
      ? requester.query(tokens[1])
      : requester.send(line));
  } catch (err) {
    state.error = err.message;
  }
}

export async function connect() {
  if (state.link !== 'offline') return;
  state.error = '';
  state.link = 'opening';
  try {
    link = await openPort({ onLine, onClose });
  } catch (err) {
    state.link = 'offline';
    // The user dismissing the port picker is not an error worth showing.
    if (err.name !== 'NotFoundError') state.error = err.message;
    return;
  }
  requester = createRequester(link.write);
  lastBeatAt = Date.now();
  state.link = 'online';
  watchdog = setInterval(() => {
    if (state.link === 'online' && Date.now() - lastBeatAt > BEAT_TIMEOUT_MS) state.link = 'stale';
  }, 500);
  setTimeout(() => {
    if (state.link === 'offline') return;
    refreshWifi();
    poller = setInterval(refreshWifi, POLL_MS);
  }, OPEN_SETTLE_MS);
}

export async function disconnect() {
  const open = link;
  if (!open) return;
  await open.close();
}

/** Asks for the WiFi state. The reply is applied in `onLine`. */
export async function refreshWifi() {
  if (!requester || requester.busy) return;
  try {
    await requester.query('WIFI_CONNECT');
  } catch {
    // A board that stopped answering is already reported by the heartbeat watchdog.
  }
}

export async function connectWifi(ssid, password) {
  state.error = '';
  const line = ['WIFI_CONNECT', encode(ssid), password ? encode(password) : null]
    .filter(Boolean)
    .join(' ');
  // The ack only says the attempt started; the card follows the polled state.
  await command(line);
  await refreshWifi();
}

/** The manual command box: send one line as typed. */
export async function sendRaw(line) {
  const text = line.trim();
  if (!text) return;
  state.error = '';
  await command(text);
}
