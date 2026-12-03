// Read-only preflight. Run before changing the legacy Pages attachment.
import { PPTX_PUBLIC_PATHS } from "./pptx-public-paths.mjs";

const files = ["/", ...PPTX_PUBLIC_PATHS];
const requests = files.flatMap((path) => [
  `https://pptx.subproject.kr${path}`,
  `https://subproject.kr/pptx${path}`,
]);
const failures = [];
async function consume() {
  while (requests.length) {
    const url = requests.shift();
    try {
      const response = await fetch(url, { method: "HEAD", redirect: "manual", signal: AbortSignal.timeout(12_000) });
      if (response.status !== 200) failures.push(`${response.status} ${url}`);
    } catch (error) {
      failures.push(`${error.name} ${url}`);
    }
  }
}
await Promise.all(Array.from({ length: 4 }, consume));
if (failures.length) {
  console.error(failures.sort().join("\n"));
  process.exitCode = 1;
} else {
  console.log(`PPTX distribution: ${files.length} exact paths at both hosts returned HTTP 200.`);
}
