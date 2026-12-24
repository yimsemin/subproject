import assert from "node:assert/strict";
import test from "node:test";
import { headersFile, responseHeaders } from "./headers.mjs";

const policyOf = (security) => new Map(responseHeaders(security)["Content-Security-Policy"].split("; ").map((rule) => {
  const [name, ...sources] = rule.split(" ");
  return [name, sources.join(" ")];
}));

test("every app starts from the same strict policy", () => {
  const policy = policyOf();
  assert.equal(policy.get("script-src"), "'self'");
  assert.equal(policy.get("frame-ancestors"), "'none'");
  assert.equal(responseHeaders()["X-Content-Type-Options"], "nosniff");
});

test("an app adds only the sources it names, and never weakens the fixed rules", () => {
  const policy = policyOf({ csp: { "script-src": ["'wasm-unsafe-eval'"], "frame-src": ["blob:"], "connect-src": ["https://*.example.com"] } });
  assert.equal(policy.get("script-src"), "'self' 'wasm-unsafe-eval'");
  assert.equal(policy.get("frame-src"), "'self' blob:");
  assert.equal(policy.get("connect-src"), "'self' https://*.example.com");
  assert.equal(policyOf().has("frame-src"), false);
  for (const csp of [{ "script-src": ["'unsafe-inline'"] }, { "script-src": ["'unsafe-eval'"] }, { "script-src": ["*"] }, { "connect-src": ["http://example.com"] },
    { "frame-ancestors": ["https://example.com"] }, { "default-src": ["https://example.com"] }, { "img-src": ["blob:; script-src *"] }]) {
    assert.throws(() => responseHeaders({ csp }), /CSP exception/);
  }
});

test("headers stay under the app's own path", () => {
  const text = headersFile("/sample/", { headers: { "Referrer-Policy": "no-referrer" }, paths: { "fonts/*": { "Cache-Control": "max-age=1" } } });
  assert.deepEqual(text.split("\n").filter((line) => line && !line.startsWith(" ")),
    ["/sample/*", "/sample/fonts/*", "https://:worker.:account.workers.dev/*"]);
  assert.equal(text.match(/Referrer-Policy: .*/g).join(), "Referrer-Policy: no-referrer");
  for (const path of ["/other/*", "../other/*", "a*b"]) assert.throws(() => headersFile("/sample/", { paths: { [path]: {} } }), /Invalid header path/);
  assert.throws(() => headersFile("/sample/", { headers: { "X-A": "1\n/*" } }), /Invalid header/);
});
