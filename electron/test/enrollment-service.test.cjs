const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const { createKioskEnrollmentService } = require("../enrollment-service.cjs");

const input = Object.freeze({
  kioskId: "8e5b3a6d-8b3f-4e21-9f43-6e7b1a2c9d10",
  deviceId: "LOBBY-01",
  authorization: "A".repeat(43),
});
const issued = Object.freeze({
  credentialId: "3f5b3a6d-8b3f-4e21-9f43-6e7b1a2c9d10",
  secret: "B".repeat(43),
  issuedAt: "2026-12-28T10:00:00Z",
});

function makeHarness(overrides = {}) {
  const saved = [];
  let preflightCalls = 0;
  const credentialStore = {
    assertProtectedStorageAvailable() {
      preflightCalls += 1;
      if (overrides.preflightError) throw new Error("storage unavailable");
    },
    async save(value) {
      if (overrides.saveError) throw new Error("disk failure");
      saved.push(value);
    },
  };
  const fetchCalls = [];
  const fetchImpl = async (url, options) => {
    fetchCalls.push({ url, options });
    if (overrides.fetchError) throw new Error("network error");
    return {
      status: overrides.status ?? 200,
      async json() {
        if (overrides.jsonError) throw new Error("invalid JSON");
        return overrides.response ?? issued;
      },
    };
  };
  return {
    saved,
    fetchCalls,
    get preflightCalls() { return preflightCalls; },
    service: createKioskEnrollmentService({
      fetchImpl,
      credentialStore,
      apiBaseUrl: overrides.apiBaseUrl ?? "https://api.faceattend.example/",
      isPackaged: overrides.isPackaged ?? true,
    }),
  };
}

describe("Electron main-process kiosk enrollment", () => {
  it("redeems over HTTPS, persists the credential, and returns metadata only", async () => {
    const harness = makeHarness();
    const result = await harness.service.enroll(input);

    assert.equal(harness.preflightCalls, 1);
    assert.equal(harness.fetchCalls.length, 1);
    assert.equal(
      harness.fetchCalls[0].url,
      `https://api.faceattend.example/api/v1/kiosk/enrollment/${input.kioskId}/redeem`,
    );
    assert.equal(harness.fetchCalls[0].options.method, "POST");
    assert.equal(harness.fetchCalls[0].options.redirect, "error");
    assert.equal(harness.fetchCalls[0].options.cache, "no-store");
    assert.deepEqual(JSON.parse(harness.fetchCalls[0].options.body), {
      deviceId: input.deviceId,
      authorization: input.authorization,
    });
    assert.deepEqual(harness.saved, [{
      credentialId: issued.credentialId,
      deviceId: input.deviceId,
      secret: issued.secret,
    }]);
    assert.deepEqual(result, {
      state: "pending_activation",
      kioskId: input.kioskId,
      deviceId: input.deviceId,
      credentialId: issued.credentialId,
    });
    assert.equal(JSON.stringify(result).includes(issued.secret), false);
    assert.equal(JSON.stringify(result).includes(input.authorization), false);
  });

  it("rejects malformed input before network access", async () => {
    const harness = makeHarness();
    await assert.rejects(
      harness.service.enroll({ ...input, authorization: "short" }),
      /incomplete or malformed/i,
    );
    assert.equal(harness.fetchCalls.length, 0);
    assert.equal(harness.preflightCalls, 0);
  });

  it("refuses HTTP endpoints in packaged builds before consuming authorization", async () => {
    const harness = makeHarness({ apiBaseUrl: "http://api.faceattend.example/" });
    await assert.rejects(harness.service.enroll(input), /must use HTTPS/i);
    assert.equal(harness.fetchCalls.length, 0);
    assert.equal(harness.preflightCalls, 0);
  });

  it("checks protected storage before sending the single-use authorization", async () => {
    const harness = makeHarness({ preflightError: true });
    await assert.rejects(harness.service.enroll(input), /storage unavailable/i);
    assert.equal(harness.fetchCalls.length, 0);
  });

  it("does not persist credentials after a rejected redemption", async () => {
    const harness = makeHarness({ status: 401 });
    await assert.rejects(harness.service.enroll(input), /rejected/i);
    assert.equal(harness.saved.length, 0);
  });

  it("does not persist or return a credential when the response is malformed", async () => {
    const harness = makeHarness({ response: { credentialId: "bad", secret: issued.secret } });
    await assert.rejects(harness.service.enroll(input), /response was invalid/i);
    assert.equal(harness.saved.length, 0);
  });

  it("fails closed if protected persistence fails after redemption", async () => {
    const harness = makeHarness({ saveError: true });
    await assert.rejects(harness.service.enroll(input), /keep the kiosk offline/i);
    assert.equal(harness.fetchCalls.length, 1);
  });

  it("does not leak network or response details in errors", async () => {
    const harness = makeHarness({ fetchError: true });
    await assert.rejects(
      harness.service.enroll(input),
      (error) => {
        assert.match(error.message, /securely/i);
        assert.equal(error.message.includes(input.authorization), false);
        return true;
      },
    );
  });
});
