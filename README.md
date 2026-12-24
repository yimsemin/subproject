# subProject

반복되고 귀찮고 시간이 걸리는 업무를 줄이려고 만든 도구를 모았습니다. PPTX 용량 정리, 영상 변환, HWP·HWPX 변환을 설치나 로그인 없이 브라우저에서 바로 할 수 있고, 파일은 서버로 보내지 않습니다.

**[subproject.kr 열기](https://subproject.kr/)** · [English](https://subproject.kr/en/) · [개발 미리보기](https://develop.subproject.workers.dev/)

[![필요해서 만든 작은 도구들: subProject 홈페이지 첫 화면](docs/images/home.png)](https://subproject.kr/)

| 이럴 때 | 써 볼 것 |
| --- | --- |
| 제출 직전 PPTX가 너무 크거나 폰트가 섞여 있을 때 | [_최종.pptx](https://subproject.kr/pptx/) |
| 영상 용량을 줄이거나 MP4로 바꿔야 할 때 | [VideoReady](https://subproject.kr/tools/videoready/) |
| HWP와 HWPX를 서로 바꿔야 할 때 | [HWP·HWPX 변환](https://subproject.kr/tools/hwp-hwpx/) |
| AI에게 맡긴 일을 바로잡고 검수하는 방법이 궁금할 때 | [요즘 AI 팀원 관리방법](https://yimsemin.gitbook.io/ai-teammate) |

채용·협업 제안은 [hello@subproject.kr](mailto:hello@subproject.kr)로 보내 주세요.

## 이 저장소에 있는 것

각 도구의 코드는 담당 저장소에 있습니다. 이 저장소는 홈페이지와, `subproject.kr`의 앱들이 함께 쓰는 코드를 관리합니다.

| 구성 | 위치 | 기준 문서 |
| --- | --- | --- |
| 홈페이지와 프로젝트 목록 | `src/`, `scripts/` | [작업 지침](AGENTS.md) |
| 앱 공용 코드(언어, 테마, 보안 헤더, 검색·공유) | `shared/` | [앱 공통 기준](docs/app-standard.md) |
| 공용 배포 도구 | `.github/actions/static-worker-release/` | [운영 지도와 배포](docs/cloudflare-cutover.md) |
| 공용 홈 버튼 | `src/static/_shared/launcher/` | [홈 버튼 연결법](docs/shared-launcher.md) |

새 도구를 만들 때는 [저장소·주소·배포 기준](docs/tool-placement.md)부터 봅니다. 남은 일은 [로드맵](docs/roadmap.md)에 있습니다.

## 실행

[`.node-version`](.node-version)에 적힌 버전의 Node.js가 필요합니다. 따로 설치할 패키지는 없습니다.

macOS에서는 `미리보기.command`, Windows에서는 `미리보기.cmd`를 더블클릭하면 브라우저에서 홈페이지가 열립니다. 파일을 고치면 자동으로 다시 빌드하고 새로 고칩니다. 실행한 창을 닫으면 종료됩니다.

```sh
npm run dev         # 터미널에서 미리보기 시작 (http://127.0.0.1:4173)
npm run check       # 빌드, 검사, 테스트
npm run check:apps  # 나란히 받아 둔 앱 저장소가 공통 기준을 지키는지 확인
```

## 프로젝트 추가 및 수정

[`src/data/projects.json`](src/data/projects.json)을 고치고 `npm run check`로 확인합니다. 항목 작성 규칙은 [작업 지침](AGENTS.md#구조와-콘텐츠-규칙)에 있습니다.

## 배포

홈페이지가 바뀐 변경을 `main`에 병합하면 자동으로 배포됩니다. 수동 배포, 로컬 Workers 확인, 복구는 [홈페이지 배포와 복구](deploy/preview-gateway/automation/README.md)를 따릅니다.
