const path = require("node:path");
const { app, BrowserWindow, ipcMain, safeStorage, session } = require("electron");
const {
  CONTENT_SECURITY_POLICY,
  SECURE_WEB_PREFERENCES,
  isAllowedRendererUrl,
} = require("./security-policy.cjs");
const { WindowsKioskCredentialStore } = require("./credential-store.cjs");
const { createKioskEnrollmentService } = require("./enrollment-service.cjs");

const STATUS_CHANNEL = "faceattend:kiosk:status";
const GET_STATUS_CHANNEL = "faceattend:kiosk:get-status";
const ENROLL_CHANNEL = "faceattend:kiosk:enroll";

let mainWindow;
let status = Object.freeze({
  state: "setup",
  lastHeartbeatAt: null,
  softwareVersion: app.getVersion(),
});

const credentialStore = new WindowsKioskCredentialStore({
  safeStorage,
  filePath: path.join(app.getPath("userData"), "kiosk-credential.dpapi"),
});

const enrollmentService = createKioskEnrollmentService({
  credentialStore,
  apiBaseUrl: process.env.FACEATTEND_API_BASE_URL,
  isPackaged: app.isPackaged,
});

function isTrustedRendererUrl(url) {
  return isAllowedRendererUrl(url, {
    isPackaged: app.isPackaged,
    packagedFilePath: path.join(__dirname, "..", "dist", "index.html"),
  });
}

function publishStatus(nextStatus) {
  status = Object.freeze({ ...nextStatus });
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(STATUS_CHANNEL, status);
  }
}

function installSessionSecurity() {
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        "Content-Security-Policy": [CONTENT_SECURITY_POLICY],
        "X-Content-Type-Options": ["nosniff"],
        "Referrer-Policy": ["no-referrer"],
      },
    });
  });

  // Camera and microphone permissions remain denied until an independently
  // reviewed, authenticated kiosk activation flow is implemented.
  session.defaultSession.setPermissionRequestHandler(
    (_webContents, _permission, callback) => callback(false),
  );
  session.defaultSession.setPermissionCheckHandler(() => false);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      ...SECURE_WEB_PREFERENCES,
      preload: path.join(__dirname, "preload.cjs"),
    },
  });

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  const rendererPath = path.join(__dirname, "..", "dist", "index.html");
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!isTrustedRendererUrl(url)) event.preventDefault();
  });
  mainWindow.webContents.on("will-redirect", (event, url) => {
    if (!isTrustedRendererUrl(url)) event.preventDefault();
  });

  mainWindow.once("ready-to-show", () => mainWindow.show());
  mainWindow.on("closed", () => {
    mainWindow = undefined;
  });

  if (!app.isPackaged && process.env.FACEATTEND_ELECTRON_DEV_URL) {
    const devUrl = process.env.FACEATTEND_ELECTRON_DEV_URL;
    if (!isTrustedRendererUrl(devUrl)) {
      throw new Error("Development renderer URL is not allowed.");
    }
    void mainWindow.loadURL(devUrl);
  } else {
    void mainWindow.loadFile(rendererPath);
  }
}

app.whenReady().then(() => {
  if (process.platform !== "win32") {
    publishStatus({
      state: "error",
      lastHeartbeatAt: null,
      softwareVersion: app.getVersion(),
    });
  } else {
    // Fail closed if DPAPI-backed storage is unavailable. No plaintext fallback.
    try {
      if (!safeStorage.isEncryptionAvailable()) {
        throw new Error("Windows protected credential storage is unavailable.");
      }
      void credentialStore.load().then(() => {
        // A stored credential is not proof of an active backend session.
        // Keep the kiosk unavailable until secure enrollment and session
        // verification are implemented in the main process.
        publishStatus({
          state: "setup",
          lastHeartbeatAt: null,
          softwareVersion: app.getVersion(),
        });
      }).catch(() => {
        publishStatus({
          state: "error",
          lastHeartbeatAt: null,
          softwareVersion: app.getVersion(),
        });
      });
    } catch {
      publishStatus({
        state: "error",
        lastHeartbeatAt: null,
        softwareVersion: app.getVersion(),
      });
    }
  }

  installSessionSecurity();
  ipcMain.handle(GET_STATUS_CHANNEL, () => status);
  ipcMain.handle(ENROLL_CHANNEL, async (event, details) => {
    if (!event.senderFrame || !isTrustedRendererUrl(event.senderFrame.url)) {
      throw new Error("Kiosk enrollment is available only to the trusted application window.");
    }
    try {
      const enrolled = await enrollmentService.enroll(details);
      publishStatus({
        state: enrolled.state,
        kioskId: enrolled.kioskId,
        deviceId: enrolled.deviceId,
        credentialId: enrolled.credentialId,
        lastHeartbeatAt: null,
        softwareVersion: app.getVersion(),
      });
      return enrolled;
    } catch {
      publishStatus({
        state: "error",
        lastHeartbeatAt: null,
        softwareVersion: app.getVersion(),
      });
      throw new Error("Kiosk enrollment could not be completed. If the authorization may have been consumed, request secure reprovisioning.");
    }
  });
  createWindow();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
