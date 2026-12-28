const { contextBridge, ipcRenderer } = require("electron");

const STATUS_CHANNEL = "faceattend:kiosk:status";
const GET_STATUS_CHANNEL = "faceattend:kiosk:get-status";

contextBridge.exposeInMainWorld("faceAttendKiosk", Object.freeze({
  getStatus: () => ipcRenderer.invoke(GET_STATUS_CHANNEL),
  onStatusChange: (listener) => {
    if (typeof listener !== "function") {
      throw new TypeError("A status listener is required.");
    }

    const handler = (_event, snapshot) => listener(snapshot);
    ipcRenderer.on(STATUS_CHANNEL, handler);
    return () => ipcRenderer.removeListener(STATUS_CHANNEL, handler);
  },
}));
