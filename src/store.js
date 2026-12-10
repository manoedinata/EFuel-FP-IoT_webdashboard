import { reactive } from 'vue';
import { openPort, grantedPorts, isSupported } from './serial/port.js';
import { createRequester, parseLine, parseScan, encode } from './serial/protocol.js';

const LOG_LIMIT = 500;
const BEAT_TIMEOUT_MS = 1500; // 3 missed beats
const OPEN_SETTLE_MS = 2000; // opening the port can reset the board
const POLL_MS = 1000; // the board pushes no WiFi state, so ask for it
// Which port was open when the page was last left, so a reload can take it back.
const LAST_PORT_KEY = 'efuel.lastPort';
// The C3's USB Serial/JTAG peripheral: its descriptors are fixed in silicon, so the
// board can only be named here. Anything else keeps its ids, to not mislabel it.
const DEVICE_NAMES = { '303a:1001': 'EFuel-ESP32' };

function deviceName(info) {
  if (!info?.usbVendorId) return 'Perangkat serial';
  const hex = (n) => n.toString(16).padStart(4, '0');
  const id = `${hex(info.usbVendorId)}:${hex(info.usbProductId)}`;
  return DEVICE_NAMES[id] ?? id;
}

// Gas sensors, read by their bare name. Each read is a fresh ~10 ms conversion.
export const SENSORS = ['MQ2', 'MQ3', 'MQ5', 'MQ6', 'MQ135'];
// Answered once a second by the poller, so these EVENT lines stay out of the log.
const POLLED = ['WIFI_CONNECT', 'WIFI_SCAN', ...SENSORS];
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

let link = null; // { write, close }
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
  // Every second beat is 1 Hz. Timers would not do: a background tab throttles them.
  if (sampler) {
    sampler.tick();
    if (poller && beats++ % 2 === 0) sample();
  }
}

function onLine(raw) {
  const line = parseLine(raw);
  if (!line) return;
  const { kind, tokens } = line;
  if (kind === 'ack') {
    // A failed sensor poll acks every second; the cards show that error instead.
    // Older firmware acks UNKNOWN to the sensors it lacks.
    const polled = POLLED.includes(tokens[1]) || (reading && tokens[1] === 'UNKNOWN');
    if (!polled) log('rx', raw);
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
  requester?.reset('port ditutup');
  requester = null;
  link = null;
  scanning = false;
  state.link = 'offline';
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
  log('tx', line);
  const tokens = line.split(/ +/);
  // Set before the ack too, so a read queued behind this request is skipped.
  if (tokens[0] === 'PUMP') pumpChangedAt = Date.now();
  try {
    // ACTION_RESP is answered with an EVENT line, every other request with an ack.
    // A sensor read is answered with an EVENT line too, under its own name.
    const isResp = tokens.length === 2 && tokens[0] === 'ACTION_RESP';
    const isRead = SENSORS.includes(tokens[0]);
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

export async function connect({ port = null } = {}) {
  if (state.link !== 'offline') return;
  state.error = '';
  state.link = 'opening';
  try {
    link = await openPort({ onLine, onClose, port });
  } catch (err) {
    state.link = 'offline';
    // The user dismissing the port picker is not an error worth showing.
    if (err.name !== 'NotFoundError') state.error = err.message;
    return;
  }
  localStorage.setItem(LAST_PORT_KEY, JSON.stringify(link.info ?? {}));
  state.device = deviceName(link.info);
  requester = createRequester(link.write);
  lastBeatAt = Date.now();
  state.link = 'online';
  watchdog = setInterval(() => {
    if (state.link === 'online' && Date.now() - lastBeatAt > BEAT_TIMEOUT_MS) state.link = 'stale';
  }, 500);
  setTimeout(() => {
    if (state.link === 'offline') return;
    poll();
    poller = setInterval(poll, POLL_MS);
    refreshTxPower(); // set-once state: read it here, and again after a change
    refreshPump(); // changes only on PUMP or a reboot, so read it then
  }, OPEN_SETTLE_MS);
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
 * Reopens the port the page had open when it was last left. The browser keeps that
 * permission per origin, so this needs no click; a port picked by hand still does.
 */
export async function restoreConnection() {
  const saved = localStorage.getItem(LAST_PORT_KEY);
  if (!state.supported || !saved) return;
  let want;
  try {
    want = JSON.parse(saved);
  } catch {
    localStorage.removeItem(LAST_PORT_KEY);
    return;
  }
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
  await refreshWifi();
  if (scanning) await refreshScan();
  if (sensing && !requester?.busy) await readSensors();
}

/**
 * One read of each sensor: `{ MQ3: { raw, volts }, ... }`, with null for a read that
 * failed. Returns null when the pump just moved and the rail is still settling.
 */
async function readSensors() {
  const values = {};
  for (const name of SENSORS) {
    // Checked before each read, because the pump can switch between two of them.
    if (!requester || Date.now() - pumpChangedAt < PUMP_SETTLE_MS) return null;
    const s = state.sensors[name];
    values[name] = null;
    try {
      reading = true;
      const tokens = await requester.read(name);
      const raw = Number(tokens[2]);
      const volts = Number(tokens[3]);
      if (!Number.isFinite(raw) || !Number.isFinite(volts)) {
        throw new Error(`balasan ${name} tidak terbaca`);
      }
      values[name] = { raw, volts };
      Object.assign(s, { raw, volts, error: '' });
      s.history.push({ at: Date.now(), volts });
      if (s.history.length > HISTORY) s.history.splice(0, s.history.length - HISTORY);
    } catch (err) {
      s.error = err.message;
    } finally {
      reading = false;
    }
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

export async function refreshPump() {
  if (!requester) return;
  try {
    await requester.query('PUMP');
  } catch {
    // A board that stopped answering is already reported by the heartbeat watchdog.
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
  refreshPump();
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
  if (scanning || !requester) return;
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
