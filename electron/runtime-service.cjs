const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DEVICE_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/;
const HEARTBEAT_INTERVAL_MS = 60_000;
const REQUEST_TIMEOUT_MS = 8_000;

function resolveApiOrigin(value, { isPackaged }) {
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error("The kiosk API address is not configured correctly.");
  }
  const secure = parsed.protocol === "https:";
  const localDevelopment =
    !isPackaged &&
    parsed.protocol === "http:" &&
    ["127.0.0.1", "localhost"].includes(parsed.hostname);
  if (
    (!secure && !localDevelopment) ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash ||
    parsed.pathname !== "/"
  ) {
    throw new Error("The kiosk API address must use HTTPS.");
  }
  return parsed.origin;
}

function createKioskRuntimeService({
  credentialStore,
  apiBaseUrl,
  isPackaged = true,
  fetchImpl = globalThis.fetch,
  onStatus = () => undefined,
  setIntervalImpl = setInterval,
  clearIntervalImpl = clearInterval,
  randomUUID = () => require("node:crypto").randomUUID(),
  softwareVersion = "unknown",
}) {
  if (!credentialStore || typeof credentialStore.load !== "function") {
    throw new TypeError("A protected credential store is required.");
  }
  if (typeof fetchImpl !== "function") {
    throw new TypeError("A fetch implementation is required.");
  }

  const origin = resolveApiOrigin(apiBaseUrl, { isPackaged });
  let interval;
  let inFlight = false;
  let stopped = false;

  function publish(state, lastHeartbeatAt = null) {
    onStatus(Object.freeze({
      state,
      lastHeartbeatAt,
      softwareVersion,
    }));
  }

  function createHeaders(credentials) {
    if (
      !credentials ||
      !DEVICE_ID_PATTERN.test(credentials.deviceId) ||
      !UUID_PATTERN.test(credentials.credentialId) ||
      typeof credentials.secret !== "string" ||
      credentials.secret.length < 16
    ) {
      throw new Error("Protected kiosk credentials are invalid.");
    }
    return {
      Accept: "application/json",
      "X-Kiosk-Device-ID": credentials.deviceId,
      "X-Kiosk-Credential-ID": credentials.credentialId,
      "X-Kiosk-Secret": credentials.secret,
      "X-Kiosk-Timestamp": new Date().toISOString(),
      "X-Kiosk-Nonce": randomUUID(),
    };
  }

  async function request(path, credentials, options = {}) {
    let response;
    try {
      response = await fetchImpl(origin + path, {
        ...options,
        headers: {
          ...createHeaders(credentials),
          ...(options.body ? { "Content-Type": "application/json" } : {}),
        },
        cache: "no-store",
        credentials: "omit",
        redirect: "error",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      const error = new Error("Kiosk backend is unreachable.");
      error.code = "NETWORK";
      throw error;
    }
    if (!response || !response.ok) {
      const error = new Error("Kiosk authentication or heartbeat was rejected.");
      error.code = response?.status === 401 || response?.status === 403
        ? "AUTHENTICATION"
        : "HTTP";
      throw error;
    }
    try {
      return await response.json();
    } catch {
      const error = new Error("Kiosk backend returned an invalid response.");
      error.code = "PROTOCOL";
      throw error;
    }
  }

  async function checkNow() {
    if (inFlight || stopped) return;
    inFlight = true;
    try {
      const credentials = await credentialStore.load();
      if (stopped) return;
      if (!credentials) {
        publish("setup");
        return;
      }

      const session = await request("/api/v1/kiosk/session", credentials);
      if (stopped) return;
      if (
        !session ||
        !UUID_PATTERN.test(session.kioskId) ||
        typeof session.deviceId !== "string" ||
        session.deviceId.trim().toUpperCase() !== credentials.deviceId.trim().toUpperCase()
      ) {
        const error = new Error("Kiosk session identity did not match the protected device.");
        error.code = "PROTOCOL";
        throw error;
      }

      const heartbeat = await request("/api/v1/kiosk/heartbeat", credentials, {
        method: "POST",
        body: JSON.stringify({ softwareVersion }),
      });
      if (stopped) return;
      if (
        !heartbeat ||
        heartbeat.kioskId !== session.kioskId ||
        typeof heartbeat.lastSeenAt !== "string" ||
        !Number.isFinite(Date.parse(heartbeat.lastSeenAt))
      ) {
        const error = new Error("Kiosk heartbeat response did not match the active session.");
        error.code = "PROTOCOL";
        throw error;
      }
      publish("authenticated", heartbeat.lastSeenAt);
    } catch (error) {
      if (stopped) return;
      if (error?.code === "NETWORK") {
        publish("offline");
      } else {
        // Do not infer whether a rejected credential means pending activation,
        // suspension or revocation. Keep the kiosk unavailable for operator review.
        publish("error");
      }
    } finally {
      inFlight = false;
    }
  }

  function start() {
    if (interval || stopped) return;
    void checkNow();
    interval = setIntervalImpl(() => void checkNow(), HEARTBEAT_INTERVAL_MS);
  }

  function stop() {
    stopped = true;
    if (interval) clearIntervalImpl(interval);
    interval = undefined;
  }

  return Object.freeze({ start, stop, checkNow });
}

module.exports = { createKioskRuntimeService, resolveApiOrigin };
