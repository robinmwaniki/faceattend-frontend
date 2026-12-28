const fs = require("node:fs/promises");
const path = require("node:path");

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DEVICE_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/;

function validateCredentials(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError("Kiosk credentials are invalid.");
  }

  const keys = Object.keys(value).sort();
  if (
    keys.length !== 3 ||
    keys[0] !== "credentialId" ||
    keys[1] !== "deviceId" ||
    keys[2] !== "secret"
  ) {
    throw new TypeError("Kiosk credentials contain unsupported fields.");
  }

  if (
    typeof value.deviceId !== "string" ||
    !DEVICE_ID_PATTERN.test(value.deviceId) ||
    typeof value.credentialId !== "string" ||
    !UUID_PATTERN.test(value.credentialId) ||
    typeof value.secret !== "string" ||
    value.secret.length < 16 ||
    value.secret.length > 4096
  ) {
    throw new TypeError("Kiosk credentials are incomplete or malformed.");
  }

  return {
    deviceId: value.deviceId,
    credentialId: value.credentialId,
    secret: value.secret,
  };
}

class WindowsKioskCredentialStore {
  constructor({ safeStorage, filePath, platform = process.platform, fsImpl = fs }) {
    if (!safeStorage || typeof safeStorage.encryptString !== "function") {
      throw new TypeError("Electron safeStorage is required.");
    }
    if (typeof filePath !== "string" || filePath.length === 0) {
      throw new TypeError("A protected credential file path is required.");
    }

    this.safeStorage = safeStorage;
    this.filePath = filePath;
    this.platform = platform;
    this.fs = fsImpl;
  }

  assertProtectedStorageAvailable() {
    if (this.platform !== "win32") {
      throw new Error("Kiosk credentials may only be persisted on Windows.");
    }
    if (!this.safeStorage.isEncryptionAvailable()) {
      throw new Error("Windows protected credential storage is unavailable.");
    }
  }

  async save(value) {
    this.assertProtectedStorageAvailable();
    const credentials = validateCredentials(value);
    const encrypted = this.safeStorage.encryptString(JSON.stringify(credentials));
    if (!Buffer.isBuffer(encrypted) || encrypted.length === 0) {
      throw new Error("Windows protected credential storage failed.");
    }

    const directory = path.dirname(this.filePath);
    const temporaryPath = `${this.filePath}.${process.pid}.tmp`;
    await this.fs.mkdir(directory, { recursive: true, mode: 0o700 });

    try {
      await this.fs.writeFile(
        temporaryPath,
        JSON.stringify({ version: 1, ciphertext: encrypted.toString("base64") }),
        { encoding: "utf8", mode: 0o600, flag: "wx" },
      );
      await this.fs.rename(temporaryPath, this.filePath);
    } catch (error) {
      await this.fs.rm(temporaryPath, { force: true }).catch(() => undefined);
      throw error;
    }
  }

  async load() {
    this.assertProtectedStorageAvailable();
    let serialized;
    try {
      serialized = await this.fs.readFile(this.filePath, "utf8");
    } catch (error) {
      if (error && error.code === "ENOENT") return null;
      throw error;
    }

    let envelope;
    try {
      envelope = JSON.parse(serialized);
    } catch {
      throw new Error("Protected kiosk credential data is invalid.");
    }

    if (
      !envelope ||
      envelope.version !== 1 ||
      typeof envelope.ciphertext !== "string" ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(envelope.ciphertext)
    ) {
      throw new Error("Protected kiosk credential data is invalid.");
    }

    let plaintext;
    try {
      plaintext = this.safeStorage.decryptString(
        Buffer.from(envelope.ciphertext, "base64"),
      );
    } catch {
      throw new Error("Protected kiosk credential data cannot be decrypted.");
    }

    let credentials;
    try {
      credentials = JSON.parse(plaintext);
      return validateCredentials(credentials);
    } catch {
      throw new Error("Protected kiosk credential data is invalid.");
    }
  }

  async clear() {
    await this.fs.rm(this.filePath, { force: true });
  }
}

module.exports = { WindowsKioskCredentialStore, validateCredentials };
