import assert from "node:assert/strict";
import { test } from "node:test";
import { activeVersion, homepageProbeInputs, projectLinks, publishProduction, uploadedVersion } from "./publish-homepage.mjs";

const old = "11111111-1111-4111-8111-111111111111";
const next = "22222222-2222-4222-8222-222222222222";
const production = "https://subproject.kr";
function fixture({ newer = false, candidateBad = false, publicBad = false, external = false } = {}) {
  let active = old;
  const commands = [];
  return { commands, deps: {
    current: () => active,
    upload: () => next,
    probe: (url) => {
      if (candidateBad && url !== production) throw new Error("Candidate failed");
      if (publicBad && url === production) {
        if (external) active = "33333333-3333-4333-8333-333333333333";
        throw new Error("Published check failed");
      }
    },
    latest: () => !newer,
    promote: (version) => { commands.push(version); active = version; },
    log: () => {},
  } };
}
test("stale and bad candidates never replace production", async () => {
  const a = fixture({ newer: true });
  assert.equal(await publishProduction(a.deps), "superseded");
  assert.deepEqual(a.commands, []);
  const b = fixture({ candidateBad: true });
  await assert.rejects(publishProduction(b.deps), /Candidate failed/);
  assert.deepEqual(b.commands, []);
});
test("only exact verified candidate is promoted, and failed health restores previous", async () => {
  const a = fixture();
  assert.equal(await publishProduction(a.deps), "published");
  assert.deepEqual(a.commands, [next]);
  const b = fixture({ publicBad: true });
  await assert.rejects(publishProduction(b.deps), /Published check failed/);
  assert.deepEqual(b.commands, [next, old]);
});
test("rollback does not overwrite another deployment", async () => {
  const a = fixture({ publicBad: true, external: true });
  await assert.rejects(publishProduction(a.deps), /Published check failed/);
  assert.deepEqual(a.commands, [next]);
});
test("accepts only a scoped version upload and an unambiguous previous version", () => {
  const r = { type: "version-upload", worker_name: "subproject", version_id: next };
  assert.equal(uploadedVersion(JSON.stringify(r)), next);
  assert.throws(() => uploadedVersion(JSON.stringify({ ...r, worker_name: "develop" })));
  assert.equal(activeVersion({ deployments: [{ versions: [{version_id: old, percentage: 100}] }] }), old);
  assert.throws(() => activeVersion({ deployments: [{ versions: [{version_id: old, percentage: 60}] }] }));
});

test("release checks every same-site project link once, and nothing else", () => {
  const link = (href) => `<a class="icon-link" href="${href}">`;
  const ko = link(`${production}/tools/qr/`) + link("https://example.invalid/") +
    `<link rel="canonical" href="${production}/">`;
  const en = link(`${production}/tools/qr/en/`) + link(`${production}/tools/qr/`);
  assert.deepEqual(projectLinks(Buffer.from(ko), en), [`${production}/tools/qr/`, `${production}/tools/qr/en/`]);
});

test("homepage deployment probes use exact packaged pages, favicon, and shared scripts", () => {
  const inputs = homepageProbeInputs((name) => Buffer.from(name));
  const assets = [
    "/style.css", "/filter.js", "/favicon.png", "/og-image.png", "/og-image-en.png",
    "/_shared/launcher/v2.css", "/_shared/launcher/v2.js", "/_shared/launcher/embed-v2.js",
    "/subproject/language.js", "/subproject/preferences.js", "/subproject/preferences.css",
  ];
  assert.deepEqual([...inputs.keys()], ["/", "/en/", ...assets]);
  assert.equal(inputs.get("/").toString(), "index.html");
  assert.equal(inputs.get("/en/").toString(), "en/index.html");
  for (const asset of assets) assert.equal(inputs.get(asset).toString(), asset.slice(1));
  assert.throws(() => homepageProbeInputs((name) => {
    if (name === "subproject/language.js") throw Error("missing language");
  }), /missing language/);
});
