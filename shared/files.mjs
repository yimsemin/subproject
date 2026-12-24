// 앱으로 복사하는 공용 파일의 목록과 원본 대조. 기준: docs/app-standard.md#공용-파일-대조
import assert from "node:assert/strict";
import { cpSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// 앱 폴더 기준 경로와 이 패키지의 원본
export const sharedFiles = {
  "subproject/language.js": "shared/language/language.js",
  "subproject/preferences.js": "shared/preferences/preferences.js",
  "subproject/preferences.css": "shared/preferences/preferences.css",
};
const own = fileURLToPath(new URL("..", import.meta.url));

export function copySharedFiles(dist) {
  for (const [file, source] of Object.entries(sharedFiles)) {
    mkdirSync(dirname(join(dist, file)), { recursive: true });
    cpSync(join(own, source), join(dist, file));
  }
}

/**
 * 빌드 결과의 공용 파일이 원본과 한 바이트도 다르지 않은지 확인한다.
 * dist  앱의 빌드 결과 폴더
 * from  원본 패키지 폴더. 생략하면 이 파일이 들어 있는 패키지
 */
export function checkSharedFiles(dist, from = own) {
  const read = (file) => {
    try { return readFileSync(file); } catch { return null; }
  };
  for (const [file, source] of Object.entries(sharedFiles)) {
    const original = read(join(from, source));
    assert(original, `Shared original is missing: ${join(from, source)}`);
    const copy = read(join(dist, file));
    assert(copy, `Shared file is missing from the build: ${file}`);
    assert(original.equals(copy), `Shared file differs from the installed subproject package: ${file}`);
  }
}
