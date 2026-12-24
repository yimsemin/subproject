// 공유 이미지(1200×630 PNG)를 같은 틀로 만든다. 설치한 Chrome을 사용한다. 기준: docs/app-standard.md#공유-이미지
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { pathToFileURL } from "node:url";

const candidates = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
];
const types = { ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml" };
const escape = (text) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
const embed = (file) => {
  assert(types[extname(file)], "Unsupported image: " + file);
  return `data:${types[extname(file)]};base64,${readFileSync(file).toString("base64")}`;
};

/**
 * cards: [{ out, name, title, address, art?, icon? }]
 * name    앱 이름
 * title   줄마다 나눈 제목. 예: ["PPTX 용량", "줄이기"]
 * address 아래에 적을 주소. 예: subproject.kr/pptx
 * art     왼쪽 절반이 빈 배경 그림(1536×1024). 없으면 icon을 오른쪽에 크게 넣는다.
 */
export function makeShareImages(cards, { chrome = process.env.CHROME ?? candidates.find(existsSync) } = {}) {
  assert(chrome && existsSync(chrome), "Chrome not found. Set CHROME to its path.");
  const work = mkdtempSync(join(tmpdir(), "share-image-"));
  try {
    for (const [index, { out, name, title, address, art, icon }] of cards.entries()) {
      const picture = art ? `<img class="art" src="${embed(art)}" alt="">` : icon ? `<img class="icon" src="${embed(icon)}" alt="">` : "";
      const page = join(work, index + ".html");
      writeFileSync(page, `<!doctype html><meta charset="utf-8"><style>
    html,body{margin:0;width:1200px;height:630px;overflow:hidden;background:#f0eee7;color:#111;
      font-family:Pretendard,"Malgun Gothic",sans-serif;word-break:keep-all}
    .art{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
    .icon{position:absolute;right:120px;top:175px;width:280px;height:280px;object-fit:contain}
    main{position:absolute;inset:80px auto 72px 80px;display:flex;flex-direction:column}
    b{font-size:34px}
    h1{margin:auto 0;font-size:60px;line-height:1.3;letter-spacing:-0.02em}
    span{font-size:28px;font-weight:700;color:#06706f}
  </style>${picture}<main><b>${escape(name)}</b><h1>${title.map(escape).join("<br>")}</h1><span>${escape(address)}</span></main>`);
      const image = join(work, index + ".png");
      execFileSync(chrome, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1",
        "--user-data-dir=" + join(work, "profile"), "--window-size=1200,630", "--screenshot=" + image,
        pathToFileURL(page).href], { stdio: "ignore", timeout: 60000 });
      const png = readFileSync(image);
      assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630], out);
      writeFileSync(out, png);
      console.log(out);
    }
  } finally {
    rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}
