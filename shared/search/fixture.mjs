// 공용 코드의 시험에서 쓰는, 기준에 맞는 가장 작은 화면과 공유 이미지
export const shareImage = (width = 1200, height = 630) => {
  const png = Buffer.alloc(24);
  png.write("89504e470d0a1a0a", 0, "hex");
  png.writeUInt32BE(width, 16);
  png.writeUInt32BE(height, 20);
  return png;
};

export const appPage = (root, { head = "", body = "" } = {}) => `<!doctype html>
<html lang="ko">
  <head>
    <meta charset="utf-8" />
    <title>견본 만들기 | 견본</title>
    <meta name="description" content="설명" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Sample" />
    <meta property="og:locale" content="ko_KR" />
    <meta property="og:title" content="견본 만들기 | 견본" />
    <meta property="og:description" content="설명" />
    <meta property="og:url" content="${root}" />
    <meta property="og:image" content="${root}og-image.png" />
    <meta property="og:image:alt" content="견본 만들기" />
    <meta name="twitter:card" content="summary_large_image" />
    <link rel="icon" href="data:image/svg+xml,%3Csvg/%3E" />
${head}  </head>
  <body>
${body}  </body>
</html>
`;

export const englishPage = { title: "Make a sample | Sample", description: "Description", image: "og-image-en.png", imageAlt: "Make a sample" };
