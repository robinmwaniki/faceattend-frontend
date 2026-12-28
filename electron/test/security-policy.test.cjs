const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const {
  CONTENT_SECURITY_POLICY,
  SECURE_WEB_PREFERENCES,
  isAllowedRendererUrl,
} = require("../security-policy.cjs");

describe("Electron renderer security policy", () => {
  it("enables isolation, sandboxing, and disables Node integration", () => {
    assert.equal(SECURE_WEB_PREFERENCES.contextIsolation, true);
    assert.equal(SECURE_WEB_PREFERENCES.sandbox, true);
    assert.equal(SECURE_WEB_PREFERENCES.nodeIntegration, false);
    assert.equal(SECURE_WEB_PREFERENCES.webSecurity, true);
    assert.equal(SECURE_WEB_PREFERENCES.webviewTag, false);
  });

  it("blocks object embedding, remote scripts, and framing in CSP", () => {
    assert.match(CONTENT_SECURITY_POLICY, /object-src 'none'/);
    assert.match(CONTENT_SECURITY_POLICY, /script-src 'self'/);
    assert.match(CONTENT_SECURITY_POLICY, /frame-ancestors 'none'/);
    assert.match(CONTENT_SECURITY_POLICY, /connect-src 'self'/);
  });

  it("allows only the exact packaged application entry point", () => {
    const packagedFilePath = path.resolve("FaceAttend", "dist", "index.html");
    const allowedUrl = pathToFileURL(packagedFilePath).href;
    assert.equal(
      isAllowedRendererUrl(allowedUrl, { isPackaged: true, packagedFilePath }),
      true,
    );
    assert.equal(
      isAllowedRendererUrl(pathToFileURL(path.resolve("Other", "dist", "index.html")).href, {
        isPackaged: true,
        packagedFilePath,
      }),
      false,
    );
    assert.equal(
      isAllowedRendererUrl("https://attacker.example/index.html", {
        isPackaged: true,
        packagedFilePath,
      }),
      false,
    );
  });

  it("allows only the exact loopback Vite origin during development", () => {
    assert.equal(
      isAllowedRendererUrl("http://127.0.0.1:5173/", { isPackaged: false }),
      true,
    );
    for (const url of [
      "http://localhost:5173/",
      "http://127.0.0.1:5174/",
      "http://127.0.0.1:5173/other",
      "http://user@127.0.0.1:5173/",
      "https://attacker.example/",
    ]) {
      assert.equal(isAllowedRendererUrl(url, { isPackaged: false }), false, url);
    }
  });
});
