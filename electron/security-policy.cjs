const path = require("node:path");
const { fileURLToPath } = require("node:url");

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
  "form-action 'self'",
].join("; ");

function isAllowedRendererUrl(rawUrl, { isPackaged, packagedFilePath }) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }

  if (parsed.username || parsed.password) return false;

  if (isPackaged) {
    if (parsed.protocol !== "file:" || typeof packagedFilePath !== "string") {
      return false;
    }

    try {
      return path.resolve(fileURLToPath(parsed)) === path.resolve(packagedFilePath);
    } catch {
      return false;
    }
  }

  return (
    parsed.protocol === "http:" &&
    parsed.hostname === "127.0.0.1" &&
    parsed.port === "5173" &&
    parsed.pathname === "/" &&
    !parsed.search &&
    !parsed.hash
  );
}

const SECURE_WEB_PREFERENCES = Object.freeze({
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true,
  webSecurity: true,
  allowRunningInsecureContent: false,
  webviewTag: false,
});

module.exports = {
  CONTENT_SECURITY_POLICY,
  SECURE_WEB_PREFERENCES,
  isAllowedRendererUrl,
};
