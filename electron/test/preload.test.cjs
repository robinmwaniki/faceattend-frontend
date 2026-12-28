const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");

describe("Electron preload bridge", () => {
  it("exposes only status retrieval and status subscription", async () => {
    const exposed = {};
    const listeners = new Map();
    const ipcRenderer = {
      invoke: async (channel, details) => ({ channel, details }),
      on: (channel, handler) => listeners.set(channel, handler),
      removeListener: (channel, handler) => {
        if (listeners.get(channel) === handler) listeners.delete(channel);
      },
    };
    const source = fs.readFileSync(
      path.join(__dirname, "..", "preload.cjs"),
      "utf8",
    );

    vm.runInNewContext(source, {
      require: (name) => {
        assert.equal(name, "electron");
        return {
          contextBridge: {
            exposeInMainWorld: (name, api) => {
              exposed[name] = api;
            },
          },
          ipcRenderer,
        };
      },
      Object,
      TypeError,
    });

    assert.deepEqual(Object.keys(exposed.faceAttendKiosk).sort(), [
      "enroll",
      "getStatus",
      "onStatusChange",
    ]);
    assert.deepEqual(await exposed.faceAttendKiosk.getStatus(), {
      channel: "faceattend:kiosk:get-status",
      details: undefined,
    });
    const enrollment = { kioskId: "kiosk-id", deviceId: "LOBBY-01", authorization: "one-time" };
    assert.deepEqual(await exposed.faceAttendKiosk.enroll(enrollment), {
      channel: "faceattend:kiosk:enroll",
      details: enrollment,
    });

    const callback = () => undefined;
    const unsubscribe = exposed.faceAttendKiosk.onStatusChange(callback);
    assert.equal(listeners.has("faceattend:kiosk:status"), true);
    unsubscribe();
    assert.equal(listeners.has("faceattend:kiosk:status"), false);
  });

  it("rejects invalid status listeners", () => {
    const exposed = {};
    vm.runInNewContext(
      fs.readFileSync(path.join(__dirname, "..", "preload.cjs"), "utf8"),
      {
        require: () => ({
          contextBridge: {
            exposeInMainWorld: (_name, api) => {
              exposed.faceAttendKiosk = api;
            },
          },
          ipcRenderer: { invoke: async () => null, on: () => undefined },
        }),
        Object,
        TypeError,
      },
    );

    assert.throws(() => exposed.faceAttendKiosk.onStatusChange("not-a-function"));
  });
});
