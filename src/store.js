import { reactive } from 'vue';
import { openPort, grantedPorts, isSupported } from './serial/port.js';
import { openMqtt } from './mqtt.js';
import { createRequester, parseLine, parseScan, parseSensors, encode } from './serial/protocol.js';

const LOG_LIMIT = 500;
const BEAT_TIMEOUT_MS = 1500; // 3 missed beats
const OPEN_SETTLE_MS = 2000; // opening the port can reset the board
const MQTT_TIMEOUT_MS = 3000; // a request crosses the internet twice, and so does its reply
const POLL_MS = 1000; // the board pushes no WiFi state, so ask for it
// Which port was open when the page was last left, so a reload can take it back.
const LAST_PORT_KEY = 'efuel.lastPort'; // or { mqtt: true }
// The broker form, with the password only when the user lets this browser keep it.
const MQTT_KEY = 'efuel.mqtt';
// The C3's USB Serial/JTAG peripheral: its descriptors are fixed in silicon, so the
// board can only be named here. Anything else keeps its ids, to not mislabel it.
const DEVICE_NAMES = { '303a:1001': 'EFuel-ESP32' };

function deviceName(info) {
  if (!info?.usbVendorId) return 'Perangkat serial';
  const hex = (n) => n.toString(16).padStart(4, '0');
  const id = `${hex(info.usbVendorId)}:${hex(info.usbProductId)}`;
  return DEVICE_NAMES[id] ?? id;
}

// Gas sensors. Each can be read by its bare name; the page reads them all with READ_ALL.
export const SENSORS = ['MQ2', 'MQ3', 'MQ5', 'MQ6', 'MQ135'];
const READ_ALL = 'MQ';
// Answered once a second by the poller, so these EVENT lines stay out of the log.
const POLLED = ['WIFI_CONNECT', 'WIFI_SCAN', READ_ALL, ...SENSORS];
// The board takes these over USB only. Sent through a broker, a WiFi password would reach
// everyone who may read the topic, so the page does not try.
const USB_ONLY = ['WIFI_CONNECT', 'WIFI_DISCONNECT', 'WIFI_SCAN', 'WIFI_TXPOWER'];
const HISTORY = 300; // 5 min at one read a second
// Switching the relay sags the 5 V rail the sensors run from: skip reads this long after.
const PUMP_SETTLE_MS = 1000;

const BLANK_WIFI = { status: 'UNKNOWN', ip: '', mac: '', reason: '', saveFail: false };
const BLANK_SCAN = { status: 'OFF', ageMs: null, networks: [] };
const BLANK_TX = { level: '', dbm: '' };
const blankSensors = () =>
  Object.fromEntries(SENSORS.map((n) => [n, { raw: null, volts: null, error: '', history: [] }]));

export const state = reactive({
  supported: isSupported(),
  link: 'offline', // offline | opening | online | stale
  via: '', // serial | mqtt, or '' while offline
  device: '',
  error: '',
  uptimeMs: null,
  wifi: { ...BLANK_WIFI },
  scan: { ...BLANK_SCAN },
  tx: { ...BLANK_TX },
  pump: '', // ON | OFF: what the firmware last commanded, not a measurement
  sensors: blankSensors(),
  log: [],
});

/** What the connect form holds. Picking a network from the scan writes here. */
export const form = reactive({ ssid: '', auth: '' });

// Filled in only by the dev server, from .env.development.local: a build would publish it.
const ENV = import.meta.env;

function savedBroker() {
  try {
    return JSON.parse(localStorage.getItem(MQTT_KEY));
  } catch {
    return null; // unreadable: start empty
  }
}

/** The broker the MQTT page saved. `connectMqtt` uses it. */
export const broker = reactive({
  url: ENV.VITE_MQTT_URL ?? '',
  topic: 'efuel/board1',
  username: ENV.VITE_MQTT_USERNAME ?? '',
  password: ENV.VITE_MQTT_PASSWORD ?? '',
  remember: true,
  ...savedBroker(),
});

/** Keeps the password out of storage, so only until a reload, unless `remember` is on. */
export function saveBroker(values) {
  Object.assign(broker, values, { topic: values.topic.replace(/\/+$/, '') });
  const { password, ...rest } = broker;
  localStorage.setItem(MQTT_KEY, JSON.stringify(broker.remember ? broker : rest));
}

/** A username without its password: it was not remembered. */
export function brokerReady() {
  return Boolean(broker.url && broker.topic && (broker.password || !broker.username));
}

let link = null; // { write, close }
let boardUp = false; // the MQTT status, when it comes before the connection is ready
let requester = null;
let watchdog = null;
let poller = null;
let lastBeatAt = 0;
let scanning = false; // the board sweeps every 10 s until WIFI_SCAN OFF
let sensing = 0; // how many views want the sensors read
let pumpChangedAt = 0;
let pumpLimit = null; // fires when the board ends a `PUMP ON <seconds>` by itself
let sampler = null; // the recorder, while a run is on: { tick, row, leave, lost }
let sampling = false;
let reading = false; // a sensor poll awaits its reply
let beats = 0;

/** A WiFi password is a real credential: it never reaches the log. */
function mask(text) {
  const tokens = text.split(/ +/);
  if (tokens[0] !== 'WIFI_CONNECT' || tokens.length < 3) return text;
  return `${tokens[0]} ${tokens[1]} ***`;
}

function log(dir, text) {
  state.log.push({ dir, text: mask(text), at: new Date() });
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
    sampler?.lost(true);
    requester?.reset('board menyala ulang');
    Object.assign(state.wifi, BLANK_WIFI);
    // A reboot turns the pump off, and the relay dropping sags the rail like a switch does.
    pumpChangedAt = Date.now();
    refreshWifi();
    refreshPump();
  }
  beat();
}

/** Drives a run: the heartbeat, or over MQTT a worker's ticks. */
function beat() {
  // Every second beat is 1 Hz. Timers would not do: a background tab throttles them.
  if (sampler) {
    sampler.tick();
    if (poller && !unreachable() && beats++ % 2 === 0) sample();
  }
}

/** Over MQTT a stale link means the board is known to be away, so do not ask it anything. */
function unreachable() {
  return state.via === 'mqtt' && state.link === 'stale';
}

/** MQTT: whether the board can be reached. */
async function onStatus(up) {
  if (state.link === 'opening') boardUp = up;
  if (state.link === 'offline' || state.link === 'opening') return;
  // Either way: the board may have rebooted, or only lost WiFi.
  requester?.reset('board terputus dari broker');
  state.pump = '';
  clearTimeout(pumpLimit);
  state.link = up ? 'online' : 'stale';
  if (!up) return;
  refreshWifi();
  refreshTxPower();
  await refreshPump();
  sampler?.leave(); // a run has a gap now, and the pump may be on: end it, which sends PUMP OFF
}

function onLine(raw) {
  const line = parseLine(raw);
  if (!line) return;
  const { kind, tokens } = line;
  if (kind === 'ack') {
    // A failed sensor poll acks every second; the cards show that error instead.
    // Older firmware acks UNKNOWN to READ_ALL.
    const polled = POLLED.includes(tokens[1]) || (reading && tokens[1] === 'UNKNOWN');
    if (!polled) log('rx', raw);
    const ours = requester?.handleAck(tokens);
    if (!ours && tokens[1] === 'PUMP') {
      // Another host switched it: USB and MQTT hosts see each other's replies.
      pumpChangedAt = Date.now();
      refreshPump();
    }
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
  // Polled state answers once a second and would push every hand-typed line out.
  if (!POLLED.includes(tokens[1])) log('rx', raw);
  if (tokens[1] === 'WIFI_CONNECT') applyWifi(tokens);
  if (tokens[1] === 'WIFI_SCAN') Object.assign(state.scan, parseScan(tokens));
  if (tokens[1] === 'WIFI_TXPOWER') Object.assign(state.tx, { level: tokens[2], dbm: tokens[3] });
  if (tokens[1] === 'PUMP') state.pump = tokens[2];
  requester?.handleEvent(tokens);
}

function onClose(err) {
  if (watchdog) clearInterval(watchdog);
  if (poller) clearInterval(poller);
  watchdog = null;
  poller = null;
  sampler?.lost(false);
  clearTimeout(pumpLimit);
  requester?.reset('koneksi ditutup');
  requester = null;
  link = null;
  scanning = false;
  state.link = 'offline';
  state.via = '';
  state.pump = '';
  state.sensors = blankSensors();
  state.device = '';
  state.uptimeMs = null;
  Object.assign(state.wifi, BLANK_WIFI);
  Object.assign(state.scan, BLANK_SCAN);
  Object.assign(state.tx, BLANK_TX);
  if (err) state.error = err.message;
}

// A dev-server hot reload replaces this module while the browser keeps the port open, and
// Chromium then refuses to open it again ("The port is already open."). Hand it back first.
if (import.meta.hot) import.meta.hot.dispose(() => link?.close());

/**
 * Sends one line and waits for its `ACTION_ACK`, which is all the board promises.
 * Resolves with whether it came and said OK; a failure is left in `state.error`.
 */
async function command(line) {
  if (!requester) {
    state.error = 'board belum terhubung';
    return false;
  }
  const tokens = line.split(/ +/);
  if (state.via === 'mqtt' && USB_ONLY.includes(tokens[0])) {
    state.error = `${tokens[0]} hanya bisa lewat USB`;
    return false;
  }
  log('tx', line);
  // Set before the ack too, so a read queued behind this request is skipped.
  if (tokens[0] === 'PUMP') pumpChangedAt = Date.now();
  try {
    // ACTION_RESP is answered with an EVENT line, every other request with an ack.
    // A sensor read is answered with an EVENT line too, under its own name.
    const isResp = tokens.length === 2 && tokens[0] === 'ACTION_RESP';
    const isRead = tokens[0] === READ_ALL || SENSORS.includes(tokens[0]);
    const name = isResp ? tokens[1] : tokens[0];
    const reply = await (isResp
      ? requester.query(name)
      : isRead
        ? requester.read(name)
        : requester.send(line));
    if (tokens[0] === 'PUMP') {
      pumpChangedAt = Date.now();
      state.pump = tokens[1];
      watchPumpLimit(tokens);
    }
    // onLine keeps the polled EVENT lines out of the log; a hand-typed request
    // for one of them would otherwise look like it got no answer at all.
    if ((isResp || isRead) && POLLED.includes(name)) log('rx', reply.join(' '));
    return true;
  } catch (err) {
    state.error = err.message;
    return false;
  }
}

/** Over USB, or over MQTT when given a broker. */
export async function connect({ port = null, mqtt = null } = {}) {
  if (state.link !== 'offline') return;
  state.error = '';
  state.link = 'opening';
  boardUp = false;
  try {
    link = mqtt
      ? await openMqtt({ ...mqtt, onLine, onStatus, onTick: beat, onClose })
      : await openPort({ onLine, onClose, port });
  } catch (err) {
    state.link = 'offline';
    // The user dismissing the port picker is not an error worth showing.
    if (err.name !== 'NotFoundError') state.error = err.message;
    return;
  }
  if (mqtt) {
    if (mqtt.remember) localStorage.setItem(LAST_PORT_KEY, JSON.stringify({ mqtt: true }));
    else localStorage.removeItem(LAST_PORT_KEY);
    state.via = 'mqtt';
    state.device = `${mqtt.topic} (MQTT)`;
    requester = createRequester(link.write, { timeoutMs: MQTT_TIMEOUT_MS });
    state.link = boardUp ? 'online' : 'stale';
    startPolling();
    return;
  }
  localStorage.setItem(LAST_PORT_KEY, JSON.stringify(link.info ?? {}));
  state.via = 'serial';
  state.device = deviceName(link.info);
  requester = createRequester(link.write);
  lastBeatAt = Date.now();
  state.link = 'online';
  watchdog = setInterval(() => {
    if (state.link === 'online' && Date.now() - lastBeatAt > BEAT_TIMEOUT_MS) state.link = 'stale';
  }, 500);
  setTimeout(() => {
    if (state.link !== 'offline') startPolling();
  }, OPEN_SETTLE_MS);
}

/** Over MQTT, through the saved broker. */
export function connectMqtt() {
  return connect({ mqtt: { ...broker } });
}

function startPolling() {
  poller = setInterval(poll, POLL_MS);
  if (unreachable()) return;
  poll();
  refreshTxPower(); // set-once state: read it here, and again after a change
  refreshPump(); // changes only on PUMP or a reboot, so read it then
}

export async function disconnect() {
  // Deliberate: do not take this port back on the next reload.
  localStorage.removeItem(LAST_PORT_KEY);
  await sampler?.leave(); // a run may have to turn the pump off first
  const open = link;
  if (!open) return;
  await open.close();
}

/**
 * Reopens the port, or the broker, the page had open when it was last left. The browser keeps that
 * permission per origin, so this needs no click; a port picked by hand still does.
 */
export async function restoreConnection() {
  const saved = localStorage.getItem(LAST_PORT_KEY);
  if (!saved) return;
  let want;
  try {
    want = JSON.parse(saved);
    if (want.mqtt) {
      if (broker.remember && brokerReady()) await connectMqtt();
      return;
    }
  } catch {
    localStorage.removeItem(LAST_PORT_KEY);
    return;
  }
  if (!state.supported) return;
  const ports = await grantedPorts();
  const match = ports.find((p) => {
    const info = p.getInfo();
    return info.usbVendorId === want.usbVendorId && info.usbProductId === want.usbProductId;
  });
  // One granted port and no match: the board enumerated with different ids.
  const port = match ?? (ports.length === 1 ? ports[0] : null);
  if (port) await connect({ port });
}

async function poll() {
  if (sampler) return; // a run has the line to itself
  if (unreachable()) return;
  await refreshWifi();
  if (scanning) await refreshScan();
  if (sensing && !requester?.busy) await readSensors();
}

/**
 * One read of every sensor: `{ MQ3: { raw, volts }, ... }`, with null for a read that
 * failed. Returns null when the pump just moved and the rail is still settling.
 */
async function readSensors() {
  if (!requester || Date.now() - pumpChangedAt < PUMP_SETTLE_MS) return null;
  const cards = state.sensors; // a disconnect meanwhile replaces it
  let read = {};
  let error = '';
  reading = true;
  try {
    read = parseSensors(await requester.read(READ_ALL));
  } catch (err) {
    error = err.message;
  }
  reading = false;
  const values = {};
  for (const name of SENSORS) {
    const s = cards[name];
    values[name] = read[name] ?? null;
    if (!values[name]) {
      s.error = error || `board gagal membaca ${name}`;
      continue;
    }
    const { raw, volts } = values[name];
    Object.assign(s, { raw, volts, error: '' });
    s.history.push({ at: Date.now(), volts });
    if (s.history.length > HISTORY) s.history.splice(0, s.history.length - HISTORY);
  }
  return values;
}

async function sample() {
  if (sampling) return;
  sampling = true;
  const mine = sampler;
  const at = Date.now();
  const values = await readSensors();
  sampling = false;
  if (values && sampler === mine) mine?.row(at, values);
}

/**
 * Reads the sensors once a second for a run, and stops polling WiFi meanwhile.
 * `tick()` fires on every heartbeat, `row(at, values)` on every read, `leave()` before
 * the user closes the port, `lost(rebooted)` when it closed or the board rebooted.
 */
export function startSampling(callbacks) {
  sampler = callbacks;
  beats = 0;
}

export function stopSampling() {
  sampler = null;
}

/** The sensors are read once a second while some view holds this; call the result to let go. */
export function watchSensors() {
  sensing++;
  return () => sensing--;
}

/** Resolves with whether the board answered. */
export async function refreshPump() {
  if (!requester) return false;
  try {
    await requester.query('PUMP');
    return true;
  } catch {
    // A board that stopped answering is already reported by the heartbeat watchdog.
    return false;
  }
}

/** The board announces nothing when a limit runs out, so notice the switch from here. */
function watchPumpLimit([, , seconds]) {
  clearTimeout(pumpLimit);
  if (!seconds) return;
  pumpLimit = setTimeout(() => {
    pumpChangedAt = Date.now();
    pumpLimit = setTimeout(refreshPump, 500);
  }, seconds * 1000);
}

/**
 * Switches the pump, for at most `seconds` when given: the board then turns it off by
 * itself. Resolves with whether the board acked OK. The ack only says the pin moved, so
 * the state is read back after.
 */
export async function setPump(on, seconds) {
  state.error = '';
  const ok = await command(['PUMP', on ? 'ON' : 'OFF', seconds].filter(Boolean).join(' '));
  const read = refreshPump();
  // Over MQTT the ack can be one to another host, so the state decides.
  if (ok && state.via === 'mqtt' && !((await read) && state.pump === (on ? 'ON' : 'OFF'))) {
    state.error = 'keadaan pompa tidak bisa dipastikan';
    return false;
  }
  return ok;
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

/** Asks for the cached network list. The reply is applied in `onLine`. */
export async function refreshScan() {
  if (!requester || requester.busy) return;
  try {
    await requester.query('WIFI_SCAN');
  } catch {
    // A board that stopped answering is already reported by the heartbeat watchdog.
  }
}

/**
 * Starts the background sweep. Each sweep briefly drops the station, so the caller
 * must stop it again as soon as the list leaves the screen.
 */
export async function startScan() {
  if (scanning || !requester || state.via === 'mqtt') return;
  scanning = true;
  await command('WIFI_SCAN ON');
  await refreshScan();
}

export async function stopScan() {
  if (!scanning) return;
  scanning = false;
  Object.assign(state.scan, BLANK_SCAN);
  await command('WIFI_SCAN OFF');
}

/** Transmit power is saved in the board's flash, so it is read once, not polled. */
export async function refreshTxPower() {
  if (!requester) return;
  try {
    await requester.query('WIFI_TXPOWER');
  } catch {
    // A board that stopped answering is already reported by the heartbeat watchdog.
  }
}

/** `MAX` or `LOW`. It applies to the next association, not to the link in progress. */
export async function setTxPower(level) {
  state.error = '';
  await command(`WIFI_TXPOWER ${level}`);
  await refreshTxPower();
}

/** One extra sweep now, whatever the mode. */
export async function rescan() {
  await command('WIFI_SCAN RETRY');
  await refreshScan();
}

/**
 * Takes the board off its network. The saved network stays in the board's flash, so a
 * reboot connects again; only Connect undoes it before that.
 */
export async function disconnectWifi() {
  state.error = '';
  await command('WIFI_DISCONNECT');
  await refreshWifi();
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
