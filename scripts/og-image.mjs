// 홈페이지 공유 이미지를 만든다: node scripts/og-image.mjs. 결과를 눈으로 확인한 뒤 커밋한다.
import { fileURLToPath } from "node:url";
import { makeShareImages } from "../shared/share-image/make.mjs";

const path = (file) => fileURLToPath(new URL("../src/static/" + file, import.meta.url));
const card = { name: "subProject", icon: path("favicon.png") };

makeShareImages([
  { ...card, out: path("og-image.png"), title: ["업무용 도구와", "AI 에이전트 자동화"], address: "subproject.kr" },
  { ...card, out: path("og-image-en.png"), title: ["Work tools and", "AI agent automation"], address: "subproject.kr/en" },
]);
