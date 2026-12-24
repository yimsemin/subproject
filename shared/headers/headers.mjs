// 모든 앱에 같은 보안 헤더를 넣고, 앱이 꼭 필요한 예외만 더한다. 기준: docs/app-standard.md#보안-헤더
import assert from "node:assert/strict";

const policy = {
  "default-src": ["'self'"],
  "script-src": ["'self'"],
  "style-src": ["'self'"],
  "font-src": ["'self'"],
  "img-src": ["'self'", "data:"],
  "connect-src": ["'self'"],
  "worker-src": ["'self'"],
  "object-src": ["'none'"],
  "base-uri": ["'none'"],
  "form-action": ["'self'"],
  "frame-ancestors": ["'none'"],
};
const fixed = ["default-src", "object-src", "base-uri", "frame-ancestors"];
// frame-src 등 기준에 없는 항목은 앱이 처음 추가할 때 'self'에서 시작한다.
const optional = ["frame-src", "media-src", "manifest-src"];

export function responseHeaders({ csp = {}, headers = {} } = {}) {
  const merged = structuredClone(policy);
  for (const [name, sources] of Object.entries(csp)) {
    assert((Object.hasOwn(policy, name) && !fixed.includes(name)) || optional.includes(name), "CSP exception is not allowed: " + name);
    assert(Array.isArray(sources) && sources.length && sources.every((source) =>
      /^(?:'wasm-unsafe-eval'|blob:|data:|https:\/\/[a-z0-9*.-]+)$/.test(source) ||
      (name === "style-src" && source === "'unsafe-inline'")), "Unsafe CSP exception for " + name);
    merged[name] = [...new Set([...(merged[name] ?? ["'self'"]), ...sources])];
  }
  return {
    "Content-Security-Policy": Object.entries(merged).map(([name, sources]) => name + " " + sources.join(" ")).join("; "),
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    ...headers,
  };
}

/**
 * Cloudflare 정적 자산의 _headers 내용을 만든다.
 * mount            공개 경로. 예: /pptx/
 * security.csp     더 허용할 출처. 예: { "script-src": ["'wasm-unsafe-eval'"] }
 * security.headers 앱 전체에 더하거나 바꿀 헤더. 예: { "Referrer-Policy": "no-referrer" }
 * security.paths   앱 경로 아래 일부에만 더할 헤더. 예: { "fonts/*": { "Cache-Control": "…" } }
 */
export function headersFile(mount, security = {}) {
  const block = (path, headers) => [path, ...Object.entries(headers).map(([name, value]) => {
    assert(/^[A-Za-z-]+$/.test(name) && typeof value === "string" && value && !/[\r\n]/.test(value), "Invalid header " + name);
    return "  " + name + ": " + value;
  })].join("\n");
  return [
    block(mount + "*", responseHeaders(security)),
    ...Object.entries(security.paths ?? {}).map(([path, headers]) => {
      assert(/^[\w./-]+\*?$/.test(path) && !path.startsWith("/") && !path.includes(".."), "Invalid header path " + path);
      return block(mount + path, headers);
    }),
    // Worker 자체 주소는 정식 주소의 사본이므로 검색에서 뺀다.
    block("https://:worker.:account.workers.dev/*", { "X-Robots-Tag": "noindex" }),
  ].join("\n\n") + "\n";
}
