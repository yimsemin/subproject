import assert from "node:assert/strict";
import { appendFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { checkSharedFiles, copySharedFiles, sharedFiles } from "./files.mjs";

test("a build passes only with exact copies of the shared files", (t) => {
  const dist = mkdtempSync(join(tmpdir(), "shared-files-"));
  t.after(() => rmSync(dist, { recursive: true, force: true }));
  for (const file of Object.keys(sharedFiles)) {
    copySharedFiles(dist);
    checkSharedFiles(dist);
    appendFileSync(join(dist, file), " ");
    assert.throws(() => checkSharedFiles(dist), new RegExp("differs from .*" + file));
    rmSync(join(dist, file));
    assert.throws(() => checkSharedFiles(dist), new RegExp("missing from the build: " + file));
  }
  copySharedFiles(dist);
  assert.throws(() => checkSharedFiles(dist, join(dist, "absent")), /original is missing/);
});
