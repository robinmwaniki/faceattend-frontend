const test = require("node:test");
const assert = require("node:assert/strict");
const { createKioskRuntimeService, resolveApiOrigin } = require("../runtime-service.cjs");

const credentials = {
  deviceId: "LOBBY-01",
  credentialId: "8e5b3a6d-8b3f-4e21-9f43-6e7b1a2c9d10",
  secret: "synthetic-kiosk-secret",
};
const kioskId = "3f5b3a6d-8b3f-4e21-9f43-6e7b1a2c9d10";

function response(value, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => value,
  };
}

function harness({ fetchImpl, storedCredentials = credentials } = {}) {
  const statuses = [];
  const requests = [];
  let timer;
  let uuid = 0;
  const service = createKioskRuntimeService({
    credentialStore: { load: async () => storedCredentials },
    apiBaseUrl: "https://api.faceattend.example/",
    fetchImpl: fetchImpl || (async (url, options) => {
      requests.push({ url, options });
      return url.endsWith("/session")
        ? response({ kioskId, deviceId: credentials.deviceId })
        : response({ kioskId, lastSeenAt: "2026-12-30T10:00:00Z", softwareVersion: "1.2.3" });
    }),
    onStatus: (status) => statuses.push(status),
    randomUUID: () => "00000000-0000-4000-8000-" + String(++uuid).padStart(12, "0"),
    softwareVersion: "1.2.3",
    setIntervalImpl: (callback, delay) => {
      timer = { callback, delay };
      return timer;
    },
    clearIntervalImpl: (value) => {
      if (timer === value) timer = undefined;
    },
  });
  return { service, statuses, requests, get timer() { return timer; } };
}

test("verifies the active kiosk then records a heartbeat without exposing credentials", async () => {
  const h = harness();
  await h.service.checkNow();

  assert.equal(h.statuses.at(-1).state, "authenticated");
  assert.equal(h.statuses.at(-1).lastHeartbeatAt, "2026-12-30T10:00:00Z");
  assert.equal(Object.hasOwn(h.statuses.at(-1), "secret"), false);
  assert.equal(h.statuses.at(-1).softwareVersion, "1.2.3");
  assert.equal(h.requests.length, 2);
  assert.equal(h.requests[0].url, "https://api.faceattend.example/api/v1/kiosk/session");
  assert.equal(h.requests[1].url, "https://api.faceattend.example/api/v1/kiosk/heartbeat");
  assert.equal(h.requests[1].options.method, "POST");
  assert.deepEqual(JSON.parse(h.requests[1].options.body), { softwareVersion: "1.2.3" });

  const firstHeaders = h.requests[0].options.headers;
  const secondHeaders = h.requests[1].options.headers;
  assert.equal(firstHeaders["X-Kiosk-Secret"], credentials.secret);
  assert.notEqual(firstHeaders["X-Kiosk-Nonce"], secondHeaders["X-Kiosk-Nonce"]);
  assert.notEqual(firstHeaders["X-Kiosk-Timestamp"], undefined);
  assert.equal(h.requests[0].options.redirect, "error");
  assert.equal(h.requests[0].options.cache, "no-store");
});

test("keeps an unprovisioned device in setup without contacting the backend", async () => {
  const h = harness({ storedCredentials: null });
  await h.service.checkNow();
  assert.equal(h.statuses.at(-1).state, "setup");
  assert.equal(h.requests.length, 0);
});

test("fails closed when the backend rejects kiosk authentication", async () => {
  const h = harness({
    fetchImpl: async () => response({ detail: "Unauthorized" }, 401),
  });
  await h.service.checkNow();
  assert.equal(h.statuses.at(-1).state, "error");
  assert.equal(h.requests.length, 0);
});

test("fails closed when the backend session is for another device", async () => {
  const h = harness({
    fetchImpl: async () => response({ kioskId, deviceId: "BACK-OFFICE-02" }),
  });
  await h.service.checkNow();
  assert.equal(h.statuses.at(-1).state, "error");
});

test("reports network loss and can recover on the next scheduled check", async () => {
  let online = false;
  const h = harness({
    fetchImpl: async (url, options) => {
      h.requests.push({ url, options });
      if (!online) throw new Error("network unavailable");
      return url.endsWith("/session")
        ? response({ kioskId, deviceId: credentials.deviceId })
        : response({ kioskId, lastSeenAt: "2026-12-30T10:01:00Z" });
    },
  });
  await h.service.checkNow();
  assert.equal(h.statuses.at(-1).state, "offline");
  online = true;
  await h.service.checkNow();
  assert.equal(h.statuses.at(-1).state, "authenticated");
});

test("rejects plaintext API origins for packaged kiosks", () => {
  assert.throws(
    () => resolveApiOrigin("http://api.faceattend.example", { isPackaged: true }),
    /must use HTTPS/,
  );
  assert.equal(
    resolveApiOrigin("http://127.0.0.1:8080/", { isPackaged: false }),
    "http://127.0.0.1:8080",
  );
});

test("starts one 60-second heartbeat loop and stops it cleanly", () => {
  const h = harness();
  h.service.start();
  assert.equal(h.timer.delay, 60_000);
  h.service.stop();
  assert.equal(h.timer, undefined);
});


test("deduplicates overlapping session and heartbeat checks", async () => {
  let releaseSession;
  let requestCount = 0;
  const sessionPending = new Promise((resolve) => {
    releaseSession = resolve;
  });
  const h = harness({
    fetchImpl: async (url, options) => {
      requestCount += 1;
      h.requests.push({ url, options });
      if (url.endsWith("/session")) return sessionPending;
      return response({ kioskId, lastSeenAt: "2026-12-30T10:02:00Z" });
    },
  });

  const firstCheck = h.service.checkNow();
  await Promise.resolve();
  const overlappingCheck = h.service.checkNow();
  await overlappingCheck;
  assert.equal(requestCount, 1);

  releaseSession(response({ kioskId, deviceId: credentials.deviceId }));
  await firstCheck;
  assert.equal(requestCount, 2);
  assert.equal(h.statuses.at(-1).state, "authenticated");
});

test("does not continue the heartbeat flow or publish status after stop during session request", async () => {
  let releaseSession;
  let requestStarted;
  const started = new Promise((resolve) => {
    requestStarted = resolve;
  });
  const sessionPending = new Promise((resolve) => {
    releaseSession = resolve;
  });
  const h = harness({
    fetchImpl: async (url, options) => {
      h.requests.push({ url, options });
      requestStarted();
      return sessionPending;
    },
  });

  const check = h.service.checkNow();
  await started;
  h.service.stop();
  releaseSession(response({ kioskId, deviceId: credentials.deviceId }));
  await check;

  assert.equal(h.requests.length, 1);
  assert.equal(h.statuses.length, 0);
});


test("does not publish authenticated status when stopped during heartbeat request", async () => {
  let releaseHeartbeat;
  let heartbeatStarted;
  const started = new Promise((resolve) => {
    heartbeatStarted = resolve;
  });
  const heartbeatPending = new Promise((resolve) => {
    releaseHeartbeat = resolve;
  });
  const h = harness({
    fetchImpl: async (url, options) => {
      h.requests.push({ url, options });
      if (url.endsWith("/session")) {
        return response({ kioskId, deviceId: credentials.deviceId });
      }
      heartbeatStarted();
      return heartbeatPending;
    },
  });

  const check = h.service.checkNow();
  await started;
  h.service.stop();
  releaseHeartbeat(response({ kioskId, lastSeenAt: "2026-12-30T10:03:00Z" }));
  await check;

  assert.equal(h.requests.length, 2);
  assert.equal(h.statuses.length, 0);
});
