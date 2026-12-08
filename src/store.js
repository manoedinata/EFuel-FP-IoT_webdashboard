import { reactive } from 'vue';
import { openPort, isSupported } from './serial/port.js';
import { createRequester, parseLine, encode } from './serial/protocol.js';

const LOG_LIMIT = 500;
const BEAT_TIMEOUT_MS = 1500; // 3 missed beats
const OPEN_SETTLE_MS = 2000; // opening the port can reset the board

export const state = reactive({
  supported: isSupported(),
  link: 'offline', // offline | opening | online | stale
  error: '',
  uptimeMs: null,
  wifi: { status: 'UNKNOWN', ip: '', mac: '', reason: '', saveFail: false },
  busy: false,
  log: [],
});

let link = null; // { write, close }
let requester = null;
let watchdog = null;
let lastBeatAt = 0;

function log(dir, text) {
  state.log.push({ dir, text, at: new Date() });
  if (state.log.length > LOG_LIMIT) state.log.splice(0, state.log.length - LOG_LIMIT);
}

function applyWifi(tokens) {
  const w = state.wifi;
  const status = tokens[2];
  if (status === 'SAVE_FAIL') {
    w.saveFail = true;
    return;
  }
  w.status = status;
  w.ip = status === 'CONNECTED' ? tokens[3] || '' : '';
  w.mac = status === 'CONNECTED' ? tokens[4] || '' : '';
  w.reason = status === 'CONNECTED' || status === 'CONNECTING' ? '' : tokens[3] || '';
  if (status === 'CONNECTING') w.saveFail = false;
}

function onHeartbeat(uptimeMs) {
  lastBeatAt = Date.now();
  const previous = state.uptimeMs;
  state.uptimeMs = uptimeMs;
  if (state.link === 'stale') state.link = 'online';
  // A smaller uptime means the board rebooted, so any request in flight is lost.
  if (previous !== null && uptimeMs < previous) {
    requester?.reset('the board rebooted');
    state.wifi = { status: 'UNKNOWN', ip: '', mac: '', reason: '', saveFail: false };
    refreshWifi();
  }
}

function onLine(raw) {
  const line = parseLine(raw);
  if (!line) return;
  const { kind, tokens } = line;
  // Heartbeats arrive twice a second and would push every other line out of the log.
  if (kind === 'event' && tokens[1] === 'HEARTBEAT') {
    onHeartbeat(Number(tokens[2]));
    return;
  }
  log('rx', raw);
  if (tokens[1] === 'WIFI' && (kind === 'resp' || kind === 'event')) applyWifi(tokens);
  if (kind === 'resp') {
    requester.handleResp(tokens);
    state.busy = requester.busy;
  }
}

function onClose(err) {
  if (watchdog) clearInterval(watchdog);
  watchdog = null;
  requester?.reset('the port was closed');
  requester = null;
  link = null;
  state.link = 'offline';
  state.busy = false;
  state.uptimeMs = null;
  if (err) state.error = err.message;
}

async function request(line) {
  if (!requester) throw new Error('not connected');
  log('tx', line);
  state.busy = true;
  try {
    return await requester.send(line);
  } finally {
    state.busy = requester?.busy ?? false;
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
    if (state.link !== 'offline') refreshWifi();
  }, OPEN_SETTLE_MS);
}

export async function disconnect() {
  const open = link;
  if (!open) return;
  await open.close();
}

export async function refreshWifi() {
  try {
    await request('STATUS WIFI');
  } catch (err) {
    state.error = err.message;
  }
}

export async function connectWifi(ssid, password) {
  state.error = '';
  const line = ['WIFI_CONNECT', encode(ssid), password ? encode(password) : null]
    .filter(Boolean)
    .join(' ');
  try {
    await request(line);
  } catch (err) {
    state.error = err.message;
    // No result line inside 16 s: resync instead of guessing.
    await refreshWifi();
  }
}

/** The manual command box: send one line as typed. */
export async function sendRaw(line) {
  const text = line.trim();
  if (!text) return;
  state.error = '';
  try {
    await request(text);
  } catch (err) {
    state.error = err.message;
  }
}
