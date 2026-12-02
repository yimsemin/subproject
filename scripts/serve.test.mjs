import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { copyFile, mkdir, mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const serveScript = fileURLToPath(new URL("./serve.mjs", import.meta.url));

async function startPreview(t, args = [], script = serveScript) {
  const child = spawn(process.execPath, [script, ...args], {
    env: { ...process.env, PORT: "0" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stderr = "";
  child.stderr.on("data", (chunk) => { stderr += chunk; });
  const exited = once(child, "exit");
  t.after(async () => {
    child.kill();
    await exited;
  });
  return Promise.race([
    once(child.stdout, "data", { signal: AbortSignal.timeout(5000) }).then(([output]) => output.toString().trim()),
    exited.then(([code, signal]) => { throw new Error(`Preview exited (${code ?? signal}): ${stderr}`); }),
  ]);
}

test("preview serves both languages and assets, and returns the custom 404", { timeout: 10000 }, async (t) => {
  const origin = await startPreview(t);
  for (const [path, status, type, content] of [
    ["/", 200, "text/html", '<html lang="ko">'],
    ["/en/", 200, "text/html", '<html lang="en">'],
    ["/style.css", 200, "text/css", ":root"],
    ["/missing-page", 404, "text/html", 'name="robots" content="noindex"'],
    ["/__reload", 404, "text/html", 'name="robots" content="noindex"'],
  ]) {
    const response = await fetch(`${origin}${path}`, { signal: AbortSignal.timeout(5000) });
    assert.equal(response.status, status, path);
    assert.equal(response.headers.get("x-subproject-preview"), "1", path);
    assert.ok(response.headers.get("content-type")?.startsWith(type), `${path}: content type`);
    const body = await response.text();
    assert.ok(body.includes(content), `${path}: content`);
    if (path === "/") assert.ok(!body.includes("/__reload"), "default mode: no reload script");
  }
  for (const [path, status] of [["/..%2fpackage.json", 403], ["/%E0%A4%A", 400]]) {
    const response = await fetch(`${origin}${path}`, { signal: AbortSignal.timeout(5000) });
    assert.equal(response.status, status, path);
    await response.text();
  }
  for (const path of ["/favicon.png", "/logo-light.png", "/logo-dark.png"]) {
    const response = await fetch(`${origin}${path}`, { signal: AbortSignal.timeout(5000) });
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.get("content-type"), "image/png", path);
    const bytes = new Uint8Array(await response.arrayBuffer());
    assert.deepEqual([...bytes.slice(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], `${path}: PNG signature`);
  }
});

test("--watch injects the live-reload script and opens an event stream", { timeout: 10000 }, async (t) => {
  const origin = await startPreview(t, ["--watch"]);
  const page = await fetch(`${origin}/`, { signal: AbortSignal.timeout(5000) });
  assert.equal(page.status, 200);
  assert.ok((await page.text()).includes('EventSource("/__reload")'));

  const stream = await fetch(`${origin}/__reload`, { signal: AbortSignal.timeout(5000) });
  try {
    assert.equal(stream.status, 200);
    assert.equal(stream.headers.get("content-type"), "text/event-stream");
  } finally {
    await stream.body?.cancel();
  }
});

test("preview survives requests while the build output is missing", { timeout: 10000 }, async (t) => {
  const dir = await mkdtemp(join(process.cwd(), ".preview-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const script = join(dir, "scripts", "serve.mjs");
  await mkdir(join(dir, "scripts"));
  await copyFile(serveScript, script);
  const origin = await startPreview(t, [], script);
  for (const path of ["/", "/style.css"]) {
    const response = await fetch(`${origin}${path}`, { signal: AbortSignal.timeout(5000) });
    assert.equal(response.status, 404, path);
    await response.text();
  }
});
