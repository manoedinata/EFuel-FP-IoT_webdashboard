// Implements UART command contract of the firmware repo. Update both together.
//
// The board is poll-driven: an action request (WIFI_CONNECT, WIFI_SCAN, PUMP) is
// answered with nothing at all, and `ACTION_RESP <name>` is the only request that
// gets a reply. Every line the board prints starts with EVENT.

export const MAX_LINE = 128;

/** Encode one request field. `%` first, otherwise the `%20` we add gets escaped again. */
export function encode(value) {
  return String(value).replace(/%/g, '%25').replace(/ /g, '%20');
}

/** `null` for a blank line. `kind: 'other'` is boot or debug output. */
export function parseLine(line) {
  const text = line.trim();
  if (!text) return null;
  const tokens = text.split(/ +/);
  return { kind: tokens[0] === 'EVENT' ? 'event' : 'other', tokens, text };
}

/**
 * Writes requests and matches `ACTION_RESP <name>` to its `EVENT <name> ...` reply.
 * One query in flight at a time, because replies carry no request ID; action
 * commands are written straight out, since they are never answered.
 * `write` takes the line with its trailing newline.
 */
export function createRequester(
  write,
  { timeoutMs = 1000, setTimer = setTimeout, clearTimer = clearTimeout } = {},
) {
  const queue = [];
  let timer = null;

  function tooLong(line) {
    return line.length + 1 > MAX_LINE
      ? new Error(`request is longer than ${MAX_LINE} characters`)
      : null;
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
      queue.shift().reject(new Error(`timeout waiting for a reply to ${job.line}`));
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

    /** An action request or a hand-typed line: written out, never awaited. */
    send(line) {
      const err = tooLong(line);
      return err ? Promise.reject(err) : Promise.resolve(write(line + '\n'));
    },

    /** Asks for the state of one action. Resolves with the tokens of its reply. */
    query(name) {
      const line = `ACTION_RESP ${name}`;
      const err = tooLong(line);
      if (err) return Promise.reject(err);
      return new Promise((resolve, reject) => {
        queue.push({ line, name, resolve, reject });
        pump();
      });
    },

    /** Feed every `EVENT` line here, in order. */
    handleEvent(tokens) {
      const job = queue[0];
      // Silence means the firmware does not know the name, so a reply for another
      // action cannot be this query's answer.
      if (!job || tokens[1] !== job.name) return;
      stopTimer();
      queue.shift();
      job.resolve(tokens);
      pump();
    },

    /** Drop everything in flight: port closed, or the board rebooted. */
    reset(reason) {
      stopTimer();
      const err = new Error(reason);
      while (queue.length) queue.shift().reject(err);
    },
  };
}
