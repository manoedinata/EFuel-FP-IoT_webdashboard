// Implements UART command contract of the firmware repo. Update both together.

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
  const kind =
    tokens[0] === 'ACTION_RESP' ? 'resp' : tokens[0] === 'EVENT' ? 'event' : 'other';
  return { kind, tokens, text };
}

function isConnecting(tokens) {
  return tokens[1] === 'WIFI' && tokens[2] === 'CONNECTING';
}

/** Reply timeout and which reply ends the request. */
export function requestSpec(line) {
  if (line.split(' ')[0] === 'WIFI_CONNECT') {
    // `ACTION_RESP WIFI CONNECTING` is interim; the result follows within 15 s.
    return { timeoutMs: 16000, isFinal: (tokens) => !isConnecting(tokens) };
  }
  return { timeoutMs: 2000, isFinal: () => true };
}

/**
 * One request in flight at a time, because replies carry no request ID.
 * `write` takes the line with its trailing newline.
 */
export function createRequester(write, { setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
  const queue = [];
  let timer = null;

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
    }, job.spec.timeoutMs);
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

    /** Resolves with the tokens of the final reply. */
    send(line) {
      if (line.length + 1 > MAX_LINE) {
        return Promise.reject(new Error(`request is longer than ${MAX_LINE} characters`));
      }
      return new Promise((resolve, reject) => {
        queue.push({ line, spec: requestSpec(line), resolve, reject });
        pump();
      });
    },

    /** Feed every `ACTION_RESP` line here, in order. */
    handleResp(tokens) {
      const job = queue[0];
      if (!job || !job.spec.isFinal(tokens)) return;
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
