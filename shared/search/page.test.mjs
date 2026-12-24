import assert from "node:assert/strict";
import test from "node:test";
import { appPage, shareImage } from "./fixture.mjs";
import { checkPage } from "./page.mjs";

const root = "https://subproject.kr/sample/";
const html = appPage(root, { head: `    <link rel="canonical" href="${root}" />\n` });
const check = (source, image = shareImage()) =>
  checkPage(source, { root, language: "ko", where: "index.html", read: (file) => { assert.equal(file, "og-image.png"); return image; } });

test("a page needs the tags that search results and link previews use", () => {
  check(html);
  for (const [from, to, error] of [
    ["견본 만들기 | 견본</title>", "견본</title>", /title must be/],
    ['<meta name="description" content="설명" />', "", /one meta description/],
    ['<meta name="description" content="설명" />', '<meta name="description" content=" " />', /empty meta description/],
    ['<meta name="description" content="설명" />', '<!-- <meta name="description" content="설명" /> -->', /one meta description/],
    ["</head>", '<meta name="robots" content="noindex, nofollow" /></head>', /must not block indexing/],
    [`canonical" href="${root}"`, `canonical" href="${root}en/"`, /wrong canonical/],
    [`og:url" content="${root}"`, `og:url" content="https://old.subproject.kr/"`, /og:url/],
    ["ko_KR", "en_US", /og:locale/],
    ["summary_large_image", "summary", /twitter:card/],
    ["data:image/svg+xml,%3Csvg/%3E", "data:,", /missing icon/],
    [`${root}og-image.png`, "https://example.com/og-image.png", /og:image must be under/],
  ]) {
    assert(html.includes(from), from);
    assert.throws(() => check(html.replace(from, to)), error);
  }
  assert.throws(() => check(html, shareImage(1200, 1200)), /1200x630/);
  assert.throws(() => check(html, Buffer.from("not an image")), /must be a PNG/);
});
