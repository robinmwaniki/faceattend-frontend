const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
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
  });

  it("blocks object embedding, remote scripts, and framing in CSP", () => {
    assert.match(CONTENT_SECURITY_POLICY, /object-src 'none'/);
    assert.match(CONTENT_SECURITY_POLICY, /script-src 'self'/);
    assert.match(CONTENT_SECURITY_POLICY, /frame-ancestors 'none'/);
    assert.match(CONTENT_SECURITY_POLICY, /connect-src 'self'/);
  });

  it("allows only the packaged local application in production", () => {
    assert.equal(
      isAllowedRendererUrl("file:///C:/Program%20Files/FaceAttend/dist/index.html", {
        isPackaged: true,
      }),
      true,
    );
    assert.equal(
      isAllowedRendererUrl("https://attacker.example/index.html", { isPackaged: true }),
      false,
    );
  });

  it("allows only the explicit loopback Vite origin during development", () => {
    assert.equal(
      isAllowedRendererUrl("http://127.0.0.1:5173/", { isPackaged: false }),
      true,
    );
    assert.equal(
      isAllowedRendererUrl("http://localhost:5173/", { isPackaged: false }),
      false,
    );
    assert.equal(
      isAllowedRendererUrl("http://127.0.0.1:5174/", { isPackaged: false }),
      false,
    );
    assert.equal(
      isAllowedRendererUrl("https://attacker.example/", { isPackaged: false }),
      false,
    );
  });
});
