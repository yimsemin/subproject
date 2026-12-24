// 검색 결과와 링크 미리보기에 필요한 태그를 확인한다. 기준: docs/app-standard.md#검색과-공유
import assert from "node:assert/strict";

const locales = { ko: "ko_KR", en: "en_US" };

export function tagsOf(html, name) {
  const source = html.replace(/<!--[\s\S]*?-->/g, "");
  return [...source.matchAll(new RegExp(`<${name}\\s(?:[^>"']|"[^"]*"|'[^']*')*>`, "gi"))].map(([tag]) =>
    Object.fromEntries([...tag.matchAll(/([\w:-]+)\s*=\s*(["'])(.*?)\2/gs)].map(([, key, , value]) => [key.toLowerCase(), value])));
}

/**
 * html     배포할 화면
 * root     앱의 공개 주소. 예: https://subproject.kr/pptx/
 * language 화면의 언어
 * where    오류에 표시할 파일 이름
 * read     앱 주소 아래 경로를 받아 파일 내용을 돌려주는 함수
 */
export function checkPage(html, { root, language, where, read }) {
  const metas = tagsOf(html, "meta");
  const links = tagsOf(html, "link");
  function meta(name) {
    const found = metas.filter((tag) => (tag.property ?? tag.name) === name);
    assert.equal(found.length, 1, `${where}: expected one meta ${name}`);
    assert(found[0].content?.trim(), `${where}: empty meta ${name}`);
    return found[0].content;
  }
  const address = root + (language === "ko" ? "" : language + "/");
  const titles = [...html.replace(/<!--[\s\S]*?-->|<svg[\s\S]*?<\/svg>/g, "").matchAll(/<title[^>]*>([^<]*)<\/title>/gi)];
  assert.equal(titles.length, 1, `${where}: expected one title`);
  assert(/^[^|]*\S \| \S[^|]*$/.test(titles[0][1].trim()), `${where}: title must be "function | name"`);
  meta("description");
  assert(!metas.some((tag) => /^(?:robots|googlebot|bingbot)$/i.test(tag.name) && /noindex/i.test(tag.content)), `${where}: must not block indexing`);
  const canonical = links.filter((tag) => tag.rel === "canonical");
  assert.equal(canonical.length, 1, `${where}: expected one canonical address`);
  assert.equal(canonical[0].href, address, `${where}: wrong canonical address`);
  assert.equal(meta("og:url"), address, `${where}: og:url`);
  assert.equal(meta("og:locale"), locales[language], `${where}: og:locale`);
  for (const name of ["og:type", "og:site_name", "og:title", "og:description", "og:image:alt"]) meta(name);
  assert.equal(meta("twitter:card"), "summary_large_image", `${where}: twitter:card`);
  assert(links.some((tag) => /(?:^|\s)icon$/.test(tag.rel) && tag.href && tag.href !== "data:,"), `${where}: missing icon`);
  const image = meta("og:image");
  assert(image.startsWith(root), `${where}: og:image must be under ${root}`);
  const png = read(image.slice(root.length));
  assert.equal(png.toString("hex", 0, 8), "89504e470d0a1a0a", `${where}: og:image must be a PNG`);
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630], `${where}: og:image must be 1200x630`);
}
