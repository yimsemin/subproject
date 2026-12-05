# subProject

subProject는 임세민이 만든 업무 자동화 도구, 유틸리티, 취미 프로젝트를 한곳에서 둘러보는 사이트입니다. 반복 업무에 쓸 도구를 찾거나, 채용·협업을 검토하며 만든 결과물을 살펴볼 수 있습니다.

[정식 배포](https://subproject.kr/) · [개발 미리보기](https://develop.subproject.workers.dev/) · [English](https://subproject.kr/?lang=en)

- [**VideoReady**](https://subproject.kr/tools/videoready/)로 브라우저에서 영상 용량을 줄이거나 MP4로 변환할 수 있습니다.
- [**Wakeup**](https://subproject.kr/tools/wakeup/)으로 브라우저에서 화면이 꺼지거나 잠기지 않게 할 수 있습니다.
- **요즘 AI 팀원 관리방법**에서 AI에 일을 맡기고 결과를 검수하는 방법을 상황별로 찾아볼 수 있습니다.

홈페이지에서 [Simple Light](https://subproject.kr/tools/simple-light/)와 [TrackTXT](https://subproject.kr/tools/tracktxt/)도 열 수 있습니다. 프로젝트 목록은 관심 있는 분류로 좁혀 볼 수 있습니다. 각 항목에 **열기** 링크가 있으면 도구나 자료를 바로 이용할 수 있고, **GitHub** 링크가 있으면 저장소를 볼 수 있습니다. 채용·협업 제안은 홈페이지 하단 **사람들**의 이메일로 보낼 수 있습니다.

## 개발·운영 시작

에이전트에게 **“subproject 참고해”**라고 요청할 때의 출발점입니다. 도구 코드는 여기서 바로 수정하지 않고, 아래에서 담당 저장소를 찾습니다.

| 하려는 일 | 먼저 볼 곳 |
| --- | --- |
| 새 도구 기획·개발 | [저장소·주소·배포 기준](docs/tool-placement.md) |
| 기존 도구 수정 | [운영 지도에서 담당 저장소 찾기](docs/cloudflare-cutover.md#현재-운영-지도) → 해당 저장소의 작업 지침과 도구 README |
| Cloudflare 운영 배포·복구 | [배포와 복구](docs/cloudflare-cutover.md#배포와-복구) |
| 공용 홈 버튼 추가·수정 | [공용 홈 버튼 연결법](docs/shared-launcher.md) |
| 홈페이지 자체 수정 | [로컬 실행](#실행) · [프로젝트 목록](#프로젝트-추가수정) |

## 실행

로컬에서 홈페이지를 수정하거나 미리 보려면 [`.node-version`](.node-version)에 지정된 Node.js가 필요합니다.

macOS에서는 `미리보기.command`, Windows에서는 `미리보기.cmd`를 더블클릭하면 브라우저에서 미리보기가 열립니다. 미리보기 실행 중에 `src/`, `scripts/build.mjs`, `scripts/content.mjs`를 수정하면 사이트를 다시 빌드하고 열린 탭을 새로고침합니다. 미리보기를 실행한 창을 닫으면 종료됩니다.

```sh
npm run dev     # 터미널에서 미리보기 시작 (http://127.0.0.1:4173)
npm run check   # 빌드 및 검사, 테스트
```

`npm run check`는 빌드 후 프로젝트 목록과 번역, 페이지의 링크와 정적 파일, CSS에 숫자와 `px` 또는 `rem`으로 직접 지정한 글자 크기를 검사하고 미리보기 테스트를 실행합니다.

## 프로젝트 추가·수정

[`src/data/projects.json`](src/data/projects.json)에서 항목을 수정한 뒤 `npm run check`로 확인합니다. 항목 작성 규칙은 [AGENTS.md](AGENTS.md#구조와-콘텐츠-규칙)에 있습니다.

## 배포

운영 홈페이지 `subproject.kr`은 Cloudflare Worker `subproject`에서 제공하며 `npm run build:workers`로 빌드합니다. 기존 Cloudflare Pages 프로젝트는 복구용으로 유지하며, Pages 빌드는 `npm run build`, 출력은 `dist`입니다. [브랜치별 배포 흐름](AGENTS.md#브랜치-운영) · [Workers 전환 및 복구 기록](docs/cloudflare-cutover.md)

### Workers 빌드와 미리보기

Pages용 `npm run build`와 출력 디렉터리 `dist`는 기존 동작과 복구용으로 유지한다. Workers는 `npm run build:workers`로 별도 산출물을 만들고, 영어 HTML은 공개 정적 파일로 올리지 않고 Worker에 넣는다. Workers에서는 `/`가 기본 한국어 주소이고 `/?lang=en`이 영어 주소다. 기존 `/en/` 계열 주소는 다른 쿼리를 보존하며 302로 새 주소에 연결한다. Worker 버전 검증 전에는 운영 주소를 바꾸지 않는다.

```sh
npm run check                   # Pages와 Workers 빌드 및 검사
npm exec --yes --package wrangler@4.170.0 -- wrangler dev --local --ip 127.0.0.1 --port 8787
# 다른 터미널에서
node scripts/check-workers-preview.mjs http://127.0.0.1:8787
```

운영 응답을 확인하려면 현재 배포본과 같은 소스를 빌드한 뒤 `node scripts/check-workers-preview.mjs https://subproject.kr/`를 실행합니다. 운영 `robots.txt`는 Cloudflare가 앞에 붙이는 관리 규칙을 제외한 사이트 규칙을 빌드 결과와 비교합니다. 미리보기에서는 응답 전체가 빌드 결과와 일치해야 합니다.

Cloudflare 권한이 있는 계정에서만 업로드한다. 대상 Worker가 아직 없으면 `wrangler.jsonc`에 Custom Domain과 Route가 없고 `workers_dev: false`인지 확인한 뒤, 별도 검증용 Worker를 최초 한 번만 생성한다.

```sh
# 최초 생성에만 사용한다. 결과에 배포 대상이 없어야 한다.
npm exec --yes --package wrangler@4.170.0 -- wrangler deploy --config wrangler.jsonc
# 이후에는 검증용 버전만 올린다.
npm exec --yes --package wrangler@4.170.0 -- wrangler versions upload --config wrangler.jsonc
```

반환된 버전 URL에 같은 검사를 실행한다. `wrangler versions deploy`나 `wrangler triggers deploy`는 실행하지 않으며, 운영 Pages, Custom Domain, Route 및 DNS를 변경하지 않는다.
