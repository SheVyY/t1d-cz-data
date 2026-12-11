// One HTTP dispatcher for every download and probe (#263). undici's RetryAgent, the library behind
// Node's own fetch, retries dropped connections, 429 and 5xx (honouring Retry-After) and resumes a
// cut body with a Range request checked against the ETag, so a 60 MB SÚKL file that loses its
// connection carries on from the last byte instead of starting again from zero.
import { Agent, type Dispatcher, RetryAgent, type RetryHandler } from "undici";

/** A header from undici dispatch options, which carry headers as an object or a flat array. */
export function dispatchHeader(
  headers: Dispatcher.DispatchOptions["headers"],
  name: string
): string | undefined {
  if (Array.isArray(headers)) {
    for (let i = 0; i + 1 < headers.length; i += 2) {
      if (String(headers[i]).toLowerCase() === name) return String(headers[i + 1]);
    }
    return undefined;
  }
  const value = (headers as Record<string, unknown> | null | undefined)?.[name];
  return value == null ? undefined : String(value);
}

const attemptsByHandler = new WeakMap<object, number>();

/**
 * Logs every repeated attempt. Why: silent retries hid the SÚKL failure for weeks (#263).
 * RetryAgent dispatches each attempt of one request with the same handler, so a handler seen
 * before marks a retry, and its Range header names the byte it resumes from.
 */
export const logRepeatedAttempts: Dispatcher.DispatcherComposeInterceptor =
  (dispatch) => (opts, handler) => {
    const attempt = (attemptsByHandler.get(handler) ?? 0) + 1;
    attemptsByHandler.set(handler, attempt);
    if (attempt > 1) {
      const from = /^bytes=(\d+)-/.exec(dispatchHeader(opts.headers, "range") ?? "")?.[1];
      const how = from ? `navazuje od bajtu ${from}` : "začíná znovu";
      console.warn(`[fetch] Pokus ${attempt} ${how}: ${String(opts.origin)}${opts.path}`);
    }
    return dispatch(opts, handler);
  };

const RETRY_POLICY: RetryHandler.RetryOptions = {
  maxRetries: 6,
  minTimeout: 2000,
  // Hand the last 429 or 5xx back as a response, so the caller's error names the HTTP status.
  throwOnError: false,
  // undici's defaults plus the mid-stream resets seen from UZIS (content-length mismatch, HTTP/2).
  errorCodes: [
    "ECONNRESET",
    "ECONNREFUSED",
    "ENOTFOUND",
    "ENETDOWN",
    "ENETUNREACH",
    "EHOSTDOWN",
    "EHOSTUNREACH",
    "EPIPE",
    "ETIMEDOUT",
    "UND_ERR_SOCKET",
    "UND_ERR_CLOSED",
    "UND_ERR_CONNECT_TIMEOUT",
    "UND_ERR_BODY_TIMEOUT",
    "UND_ERR_RES_CONTENT_LENGTH_MISMATCH",
    "ERR_HTTP2_STREAM_ERROR",
  ],
};

/** Builds the dispatcher with the policy above; tests pass shorter waits. */
export function createRetryingDispatcher(overrides: RetryHandler.RetryOptions = {}): RetryAgent {
  return new RetryAgent(new Agent().compose(logRepeatedAttempts), {
    ...RETRY_POLICY,
    ...overrides,
  });
}

/** The one dispatcher every download and probe shares. */
export const retryingDispatcher = createRetryingDispatcher();

/**
 * Runs `fn` with its own dispatcher and destroys it afterwards. Why: on 11. 12. 2026 retries to
 * a dead host kept Node running 26 minutes after the probe had printed its result. Destroying
 * the dispatcher ends every attempt still pending.
 */
export async function withDispatcher<T>(
  overrides: RetryHandler.RetryOptions,
  fn: (dispatcher: RetryAgent) => Promise<T>
): Promise<T> {
  const dispatcher = createRetryingDispatcher(overrides);
  try {
    return await fn(dispatcher);
  } finally {
    await dispatcher.destroy().catch(() => {});
  }
}
