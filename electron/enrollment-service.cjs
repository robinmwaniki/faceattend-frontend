const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const DEVICE_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/;
const SECRET_PATTERN = /^[A-Za-z0-9_-]{43}$/;

function validateEnrollmentInput(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError("Enrollment details are invalid.");
  }
  const { kioskId, deviceId, authorization } = value;
  if (
    typeof kioskId !== "string" ||
    !UUID_PATTERN.test(kioskId) ||
    typeof deviceId !== "string" ||
    !DEVICE_ID_PATTERN.test(deviceId) ||
    typeof authorization !== "string" ||
    !TOKEN_PATTERN.test(authorization)
  ) {
    throw new TypeError("Enrollment details are incomplete or malformed.");
  }
  return { kioskId, deviceId, authorization };
}

function validateApiBaseUrl(value, { isPackaged }) {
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

function createKioskEnrollmentService({
  fetchImpl = globalThis.fetch,
  credentialStore,
  apiBaseUrl,
  isPackaged = true,
}) {
  if (typeof fetchImpl !== "function") {
    throw new TypeError("A fetch implementation is required.");
  }
  if (!credentialStore || typeof credentialStore.save !== "function") {
    throw new TypeError("A protected credential store is required.");
  }

  return Object.freeze({
    async enroll(input) {
      const { kioskId, deviceId, authorization } = validateEnrollmentInput(input);
      const origin = validateApiBaseUrl(apiBaseUrl, { isPackaged });

      // Check DPAPI availability before consuming the single-use server token.
      if (typeof credentialStore.assertProtectedStorageAvailable !== "function") {
        throw new Error("Protected Windows credential storage is unavailable.");
      }
      credentialStore.assertProtectedStorageAvailable();

      let response;
      try {
        response = await fetchImpl(
          `${origin}/api/v1/kiosk/enrollment/${kioskId}/redeem`,
          {
            method: "POST",
            headers: {
              Accept: "application/json",
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ deviceId, authorization }),
            cache: "no-store",
            credentials: "omit",
            redirect: "error",
            signal: AbortSignal.timeout(10000),
          },
        );
      } catch {
        throw new Error("Kiosk enrollment could not reach the backend securely.");
      }

      if (!response || response.status !== 200) {
        throw new Error("Kiosk enrollment was rejected or could not be completed.");
      }

      let issued;
      try {
        issued = await response.json();
      } catch {
        throw new Error("The enrollment response was invalid.");
      }
      if (
        !issued ||
        typeof issued !== "object" ||
        !UUID_PATTERN.test(issued.credentialId) ||
        typeof issued.secret !== "string" ||
        !SECRET_PATTERN.test(issued.secret)
      ) {
        throw new Error("The enrollment response was invalid.");
      }

      try {
        await credentialStore.save({
          credentialId: issued.credentialId,
          deviceId,
          secret: issued.secret,
        });
      } catch {
        // The backend credential has already been issued and cannot be read again.
        throw new Error(
          "The kiosk credential could not be protected locally. Keep the kiosk offline and request secure reprovisioning.",
        );
      }

      // Never return credential material across the IPC boundary.
      return Object.freeze({
        state: "pending_activation",
        kioskId,
        deviceId,
        credentialId: issued.credentialId,
      });
    },
  });
}

module.exports = {
  createKioskEnrollmentService,
  validateApiBaseUrl,
  validateEnrollmentInput,
};
