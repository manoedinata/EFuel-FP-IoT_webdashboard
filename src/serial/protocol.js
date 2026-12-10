// Implements UART command contract of the firmware repo. Update both together.
//
// The board is poll-driven. An action request (WIFI_CONNECT, WIFI_SCAN, PUMP)
// answers one `ACTION_ACK <name> OK|ERROR` line and nothing else, so the outcome
// of the action itself is read afterwards with `ACTION_RESP <name>`, which answers
// an `EVENT` line. A sensor reading (MQ2, MQ3, MQ5, MQ6, MQ135) is asked for by its bare name and
// answers an `EVENT` line too, or `ACTION_ACK <name> ERROR` when nothing was read. MQ reads them all.
// Every line the board prints starts with ACTION_ACK or EVENT. Replies go to the USB and
// MQTT hosts alike, so a line may answer another host's request.

export const MAX_LINE = 128;

/** Encode one request field. `%` first, otherwise the `%20` we add gets escaped again. */
export function encode(value) {
  return String(value).replace(/%/g, '%25').replace(/ /g, '%20');
}

const KINDS = { EVENT: 'event', ACTION_ACK: 'ack' };

/**
 * Undo `encode` on a reply field. An invalid escape such as `100%` or `%zz` is kept
 * literally, as the contract says; a run of escapes is decoded together, so a
 * multi-byte character survives.
 */
export function decode(value) {
  return String(value).replace(/(?:%[0-9A-Fa-f]{2})+/g, (run) => {
    try {
      return decodeURIComponent(run);
    } catch {
      return run;
    }
  });
}

/**
 * Reads `EVENT WIFI_SCAN <status> ...`. For RESULT the rest is `<count> <age_ms>`
 * and then `<count>` groups of `<ssid> <rssi> <auth>`; nothing follows the list.
 */
export function parseScan(tokens) {
  const status = tokens[2] ?? 'OFF';
  if (status !== 'RESULT') return { status, ageMs: null, networks: [] };
  const count = Number(tokens[3]);
  const networks = [];
  for (let i = 0; i < count; i++) {
    const at = 4 + 1 + i * 3; // past <count> and <age_ms>
    if (tokens[at] === undefined) break; // a short line: keep what did arrive
    networks.push({
      ssid: decode(tokens[at]),
      rssi: Number(tokens[at + 1]),
      auth: tokens[at + 2] ?? 'UNKNOWN',
    });
  }
  return { status, ageMs: Number(tokens[4]), networks };
}

/**
 * Reads `EVENT MQ <name> <raw> <volts> ...` into `{ MQ3: { raw, volts }, ... }`. A sensor
 * that could not be read (`<name> - -`) is null.
 */
export function parseSensors(tokens) {
  const values = {};
  for (let i = 2; i < tokens.length; i += 3) {
    const raw = Number(tokens[i + 1]);
    const volts = Number(tokens[i + 2]);
    values[tokens[i]] = Number.isFinite(raw) && Number.isFinite(volts) ? { raw, volts } : null;
  }
  return values;
}

/** `null` for a blank line. `kind: 'other'` is boot or debug output. */
export function parseLine(line) {
  const text = line.trim();
  if (!text) return null;
  const tokens = text.split(/ +/);
  return { kind: KINDS[tokens[0]] ?? 'other', tokens, text };
}

/**
 * Writes requests and matches each one to its reply: an action request to its
 * `ACTION_ACK`, an `ACTION_RESP <name>` to its `EVENT <name> ...` line. One request
 * in flight at a time, because replies carry no request ID and only their order
 * tells them apart. `write` takes the line with its trailing newline.
 */
export function createRequester(
  write,
  { timeoutMs = 1000, setTimer = setTimeout, clearTimer = clearTimeout } = {},
) {
  const queue = [];
  let timer = null;

  function tooLong(line) {
    return line.length + 1 > MAX_LINE
      ? new Error(`permintaan melebihi ${MAX_LINE} karakter`)
      : null;
  }

  function enqueue(job) {
    const err = tooLong(job.line);
    if (err) return Promise.reject(err);
    return new Promise((resolve, reject) => {
      queue.push({ ...job, resolve, reject });
      pump();
    });
  }

  /** Finishes the request at the head of the queue and starts the next one. */
  function settle(decide) {
    stopTimer();
    const job = queue.shift();
    decide(job.resolve, job.reject);
    pump();
  }

  function stopTimer() {
    if (timer !== null) clearTimer(timer);
    timer = null;
  }

  function pump() {
    if (timer !== null || queue.length === 0) return;
    const job = queue[0];
    timer = setTimer(() => {
      timer = null;
      queue.shift().reject(new Error(`board tidak menjawab ${job.line}`));
      pump();
    }, timeoutMs);
    Promise.resolve()
      .then(() => write(job.line + '\n'))
      .catch((err) => {
        if (queue[0] === job) {
          stopTimer();
          queue.shift().reject(err);
          pump();
        }
      });
  }

  return {
    get busy() {
      return queue.length > 0;
    },

    /**
     * An action request or a hand-typed line. Resolves with the tokens of its
     * `ACTION_ACK` line, rejects when that ack says ERROR.
     */
    send(line) {
      return enqueue({ line, wants: 'ack' });
    },

    /** Asks for the state of one action. Resolves with the tokens of its `EVENT` reply. */
    query(name) {
      return enqueue({ line: `ACTION_RESP ${name}`, name, wants: 'event' });
    },

    /** Reads one sensor now, or all of them with `MQ`. Resolves with the tokens of its `EVENT` reply. */
    read(name) {
      return enqueue({ line: name, name, wants: 'event' });
    },

    /** Feed every `EVENT` line here, in order. */
    handleEvent(tokens) {
      const job = queue[0];
      // A reply that names another action belongs to no request of ours.
      if (!job || job.wants !== 'event' || tokens[1] !== job.name) return;
      settle((resolve) => resolve(tokens));
    },

    /** Feed every `ACTION_ACK` line here, in order. Returns whether it was for us. */
    handleAck(tokens) {
      const job = queue[0];
      const word = job?.line.split(' ')[0];
      // An ack names its request's first word, or UNKNOWN; any other is to another host.
      if (!job || (tokens[1] !== word && tokens[1] !== 'UNKNOWN')) return false;
      if (job.wants === 'event') {
        // A query is acked only for an unknown name; a sensor read, when the ADC is silent.
        const why =
          tokens[1] === job.name ? `board gagal membaca ${job.name}` : `board tidak mengenali ${job.name}`;
        settle((resolve, reject) => reject(new Error(why)));
        return true;
      }
      if (tokens[2] === 'OK') {
        settle((resolve) => resolve(tokens));
        return true;
      }
      settle((resolve, reject) => reject(new Error(`board menolak ${word}`)));
      return true;
    },

    /** Drop everything in flight: port closed, or the board rebooted. */
    reset(reason) {
      stopTimer();
      const err = new Error(reason);
      while (queue.length) queue.shift().reject(err);
    },
  };
}
