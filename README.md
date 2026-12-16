# subProject

subProject는 임세민이 만든 업무 자동화 도구, 유틸리티, 취미 프로젝트를 한곳에서 둘러보는 사이트입니다. 반복 업무에 쓸 도구를 찾거나, 채용·협업을 검토하며 만든 결과물을 살펴볼 수 있습니다.

[정식 배포](https://subproject.kr/) · [개발 미리보기](https://develop.subproject.workers.dev/) · [English](https://subproject.kr/en/)

- [**VideoReady**](https://subproject.kr/tools/videoready/)로 브라우저에서 영상 용량을 줄이거나 MP4로 변환할 수 있습니다.
- [**Wakeup**](https://subproject.kr/tools/wakeup/)으로 브라우저에서 화면이 꺼지거나 잠기지 않게 할 수 있습니다.
- **요즘 AI 팀원 관리방법**에서 AI에 일을 맡기고 결과를 검수하는 방법을 상황별로 찾아볼 수 있습니다.

홈페이지에서 [Simple Light](https://subproject.kr/tools/simple-light/)와 [TrackTXT](https://subproject.kr/tools/tracktxt/)도 열 수 있습니다. 프로젝트 목록은 관심 있는 분류로 좁혀 볼 수 있습니다. 각 항목의 지구본 아이콘(**열기**)으로 도구나 자료를 바로 이용할 수 있고, GitHub 아이콘으로 저장소를 볼 수 있습니다. `/tools/` 아래 도구는 "subProject Tools" 표에 따로 모여 있습니다. 채용·협업 제안은 홈페이지 하단 **사람들**의 이메일로 보낼 수 있습니다.

## 개발·운영 시작

| 하려는 일 | 먼저 볼 곳 |
| --- | --- |
| 남은 일 확인 | [로드맵](docs/roadmap.md) |
| 새 도구 기획·개발 | [저장소·주소·배포 기준](docs/tool-placement.md) |
| 기존 도구 수정 | [운영 지도에서 담당 저장소 찾기](docs/cloudflare-cutover.md#현재-운영-지도) → 해당 저장소의 작업 지침과 도구 README |
| Cloudflare 운영 배포·복구 | [배포와 복구](docs/cloudflare-cutover.md#배포와-복구) |
| 공용 홈 버튼 추가·수정 | [공용 홈 버튼 연결법](docs/shared-launcher.md) |
| 홈페이지 자체 수정 | [로컬 실행](#실행) · [프로젝트 목록](#프로젝트-추가-및-수정) |

## 실행

로컬에서 홈페이지를 수정하거나 미리 보려면 [`.node-version`](.node-version)에 지정된 Node.js가 필요합니다.

macOS에서는 `미리보기.command`, Windows에서는 `미리보기.cmd`를 더블클릭하면 브라우저에서 미리보기가 열립니다. 미리보기 실행 중에 `src/`나 빌드 스크립트를 수정하면 사이트를 다시 빌드하고 열린 탭을 새로고침합니다. 미리보기를 실행한 창을 닫으면 종료됩니다.

```sh
npm run dev     # 터미널에서 미리보기 시작 (http://127.0.0.1:4173)
npm run check   # 빌드 및 검사, 테스트
```

`npm run check`는 Pages와 Workers 빌드, 콘텐츠·정적 자산 검사, 로컬 미리보기·Worker·공유 설정·배포 자동화 테스트를 실행합니다.

## 프로젝트 추가 및 수정

[`src/data/projects.json`](src/data/projects.json)에서 항목을 수정한 뒤 `npm run check`로 확인합니다. 항목 작성 규칙은 [AGENTS.md](AGENTS.md#구조와-콘텐츠-규칙)에 있습니다.

## 배포

홈페이지 배포·재배포·복구는 [홈페이지 배포와 복구](deploy/preview-gateway/automation/README.md)를 따릅니다. [브랜치 운영](AGENTS.md#브랜치-운영)과 [운영 지도](docs/cloudflare-cutover.md#현재-운영-지도)에서 병합 흐름과 담당 Worker를 확인할 수 있습니다.

### 로컬 Workers 미리보기

저장소 루트에서 Workers 산출물을 `dist-worker/`에 빌드하고 로컬 서버를 시작합니다. Pages 호환 빌드는 `npm run build`로 실행하며 출력은 `dist/`입니다.

```sh
npm run build:workers
npm exec --yes --package wrangler@4.170.0 -- wrangler dev --local --ip 127.0.0.1 --port 8787
```

다른 터미널에서 `node scripts/check-workers-preview.mjs http://127.0.0.1:8787`을 실행합니다. 운영 응답을 확인할 때는 운영 배포와 같은 커밋의 Workers 빌드를 사용하고 검사 주소를 `https://subproject.kr/`로 지정합니다. 운영 `robots.txt`는 Cloudflare의 관리 규칙을 제외한 사이트 규칙을 비교합니다.
