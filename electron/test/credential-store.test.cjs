const assert = require("node:assert/strict");
const { after, before, describe, it } = require("node:test");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { WindowsKioskCredentialStore } = require("../credential-store.cjs");

const credentials = Object.freeze({
  deviceId: "LOBBY-01",
  credentialId: "8e5b3a6d-8b3f-4e21-9f43-6e7b1a2c9d10",
  secret: "synthetic-test-secret-value",
});

function fakeSafeStorage() {
  return {
    isEncryptionAvailable: () => true,
    encryptString: (value) => Buffer.from(value, "utf8"),
    decryptString: (value) => value.toString("utf8"),
  };
}

describe("WindowsKioskCredentialStore", () => {
  let directory;
  let filePath;

  before(async () => {
    directory = await fs.mkdtemp(path.join(os.tmpdir(), "faceattend-kiosk-"));
    filePath = path.join(directory, "protected", "credential.json");
  });

  after(async () => {
    await fs.rm(directory, { recursive: true, force: true });
  });

  it("stores only encrypted ciphertext and restores the credential", async () => {
    const store = new WindowsKioskCredentialStore({
      safeStorage: fakeSafeStorage(),
      filePath,
      platform: "win32",
    });

    await store.save(credentials);
    const rawFile = await fs.readFile(filePath, "utf8");
    assert.equal(rawFile.includes(credentials.secret), false);
    assert.deepEqual(await store.load(), credentials);
  });

  it("does not persist credentials when protected storage is unavailable", async () => {
    const store = new WindowsKioskCredentialStore({
      safeStorage: { ...fakeSafeStorage(), isEncryptionAvailable: () => false },
      filePath: path.join(directory, "unavailable", "credential.json"),
      platform: "win32",
    });

    await assert.rejects(store.save(credentials), /protected credential storage is unavailable/i);
    await assert.rejects(fs.access(path.join(directory, "unavailable", "credential.json")));
  });

  it("refuses to persist kiosk credentials on non-Windows platforms", async () => {
    const store = new WindowsKioskCredentialStore({
      safeStorage: fakeSafeStorage(),
      filePath,
      platform: "linux",
    });

    await assert.rejects(store.save(credentials), /only be persisted on Windows/i);
  });

  it("rejects malformed and extra credential fields before encryption", async () => {
    const safeStorage = fakeSafeStorage();
    let encryptCalls = 0;
    const store = new WindowsKioskCredentialStore({
      safeStorage: {
        ...safeStorage,
        encryptString: (value) => {
          encryptCalls += 1;
          return safeStorage.encryptString(value);
        },
      },
      filePath,
      platform: "win32",
    });

    await assert.rejects(
      store.save({ ...credentials, secret: "" }),
      /incomplete or malformed/i,
    );
    await assert.rejects(
      store.save({ ...credentials, refreshToken: "unexpected" }),
      /unsupported fields/i,
    );
    assert.equal(encryptCalls, 0);
  });

  it("returns null when no credential has been provisioned", async () => {
    const store = new WindowsKioskCredentialStore({
      safeStorage: fakeSafeStorage(),
      filePath: path.join(directory, "not-created.json"),
      platform: "win32",
    });
    assert.equal(await store.load(), null);
  });

  it("fails closed when the protected file is malformed", async () => {
    const malformedPath = path.join(directory, "malformed.json");
    await fs.writeFile(malformedPath, "not-json", "utf8");
    const store = new WindowsKioskCredentialStore({
      safeStorage: fakeSafeStorage(),
      filePath: malformedPath,
      platform: "win32",
    });
    await assert.rejects(store.load(), /protected kiosk credential data is invalid/i);
  });

  it("removes the protected credential on explicit clear", async () => {
    const store = new WindowsKioskCredentialStore({
      safeStorage: fakeSafeStorage(),
      filePath,
      platform: "win32",
    });
    await store.save(credentials);
    await store.clear();
    assert.equal(await store.load(), null);
  });
});
