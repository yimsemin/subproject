# subproject.kr 운영 지도와 배포

## 현재 운영 지도

| 공개 경로 | 소스 저장소 | 운영 Worker |
| --- | --- | --- |
| `/`, `/en/`, `/_shared/*`, `/subproject/*` | `subproject` | `subproject` |
| 등록된 `/tools/<slug>/` (TrackTXT 제외) | `subproject-tools` | `subproject-tools` |
| `/tools/tracktxt/`와 하위 API | `tracktxt` | `subproject-tracktxt` |
| `/blockplan/` | `blockplan` | `blockplan` |
| `/estipdf/` | `estiPDF` | `estipdf` |
| `/uthabiti/` | `uthabiti` | `uthabiti` |
| `/hwpx` · `/hwpx/` | `_finalhwpx` | `finalhwpx` |
| `/pptx/` | `_finalpptx` | `finalpptx` |

도구 모음에서 함께 배포하는 경로는 `subproject-tools`의 `tools/<slug>/tool.json` 등록 규칙을 따릅니다. `/tools`와 `/tools/`는 별도 목록이 아니라 홈으로 이동합니다. TrackTXT의 정확한 하위 경로는 자체 Worker가 우선하며, 슬래시만 없는 주소는 상위 도구 Worker가 넘겨 줍니다. 포트폴리오에 비공개 도구나 내부 편집기 링크를 새로 공개하지 않습니다.

루트는 Worker의 Custom Domain으로, 나머지는 `subproject.kr/<경로>/*` 형식의 Zone Route로 연결합니다. 더 구체적인 Route가 우선하므로 TrackTXT의 Route를 제거하면 그 주소는 `/tools/*`의 통합 도구 Worker로 연결됩니다. Pages 프로젝트 `subprojectkr`는 보존만 하며 정식 도메인에 연결되어 있지 않습니다.

정식판과 같은 경로의 공개 미리보기는 [미리보기 운영 기준](../deploy/preview-gateway/README.md)을 따릅니다.

## 검증 역할 분담

홈페이지 변경은 작업 브랜치에서 로컬로 검사합니다. 수동 미리보기는 빌드·패키지와 실제 접속을 확인합니다. 정식 배포는 게시 직전에 실제 배포 커밋의 빌드와 핵심 테스트를 한 번 실행합니다. 공용 배포 액션, `shared/`, `ci.yml`을 바꾸는 `main` 대상 PR에서는 배포 액션과 공용 코드의 회귀 테스트를 실행합니다.

| 바뀐 것 | 담당 저장소에서 검증 | 운영 주소에서 한 번 확인 |
| --- | --- | --- |
| 홈·언어 이동·공용 홈 버튼 | `subproject`: `npm run check`와 루트 Worker 미리보기 검사. 공용 파일의 응답과 버튼 자체의 동작은 여기서 책임집니다. | 홈의 영향받은 링크를 확인합니다. 공용 버튼 수정이라면 연결된 도구에서 버튼 노출과 홈 이동, 좁은 화면 겹침을 확인합니다. 도구 핵심 기능은 다시 검사하지 않습니다. |
| 도구 모음에 등록된 `/tools/<slug>/` | `subproject-tools`: 도구 테스트와 통합 빌드, 앱이 소유한 경로·정적 자산·홈 버튼 연결, 필요한 경우 배포 자산 호환성. | 바뀐 도구의 핵심 흐름과 같은 Worker에 묶인 나머지 도구의 진입만 확인합니다. `/tools/*` 경로 설정을 건드렸다면 TrackTXT가 여전히 별도 Worker로 연결되는지도 확인합니다. |
| 독립 Worker·주소·Route·리디렉션 | 각 도구 저장소는 자체 기능과 배포본을, `subproject` 운영 지도는 공개 주소·Worker 우선순위·구 주소 전환을 관리합니다. | 새 주소와 경계에 있는 이웃 주소를 확인하고, 기존 주소를 바꿨다면 리디렉션이나 기존 API 동작을 확인합니다. |

배포 담당자는 영향받은 운영 경로를 확인하고 결과를 기록합니다.

## 배포와 복구

| 변경 | 배포 정책 |
| --- | --- |
| 일반 변경·PR | 로컬에서 검증합니다. |
| develop 미리보기 | GitHub Actions에서 수동 실행합니다. 검증 성공 시 공개 미리보기만 갱신합니다. |
| main 병합 | 앱·런타임 파일이 바뀌었을 때 검사를 통과하면 해당 Worker의 정식판을 자동 배포합니다. 문서만 바뀌면 건너뜁니다. |

모든 담당 저장소가 이 정책을 씁니다. 홈페이지의 실행 방법은 [홈페이지 배포](#홈페이지-배포)를, 각 도구의 빌드와 호환성 확인은 담당 저장소 문서를 따릅니다. 같은 Worker의 앱 배포를 GitHub Actions와 Cloudflare Git 연동 양쪽에 켜지 않습니다.

1. 작업 PR과 담당 저장소의 검사를 통과한 커밋을 확인합니다. 앱 버전 배포에서 DNS와 Route는 변경하지 않습니다.
2. 운영에 올리기 직전 Cloudflare에서 대상 Worker와 현재 100% 버전을 확인합니다. 해당 버전을 복구 후보로 기록하고, 프리뷰에서 해당 공개 경로와 이웃 경로를 확인합니다.
3. `subproject-tools`는 도구가 한 번에 배포·복구됩니다. VideoReady가 참조하는 파일 경로가 바뀌는 경우 `subproject-tools`의 `docs/release-assets.md`를 따라 기존 탭과 새 탭을 두 방향으로 확인합니다.
4. 정확히 검증한 버전만 활성화합니다. 배포 후 현재 버전과 주요 공개 링크를 확인합니다. 실패하면 **같은 Worker의 검증된 복구 버전**으로만 되돌리고 동일한 링크를 다시 확인합니다. 일상적인 파일 변경 복구를 위해 도메인 연결을 해제하지 않습니다.

현재 활성 버전은 Cloudflare Deployments 또는 `wrangler deployments list --name <worker>`에서, 배포한 커밋과 검증 결과는 GitHub Actions 실행에서 확인합니다.

### 홈페이지 배포

- **실행:** [Deploy homepage](https://github.com/yimsemin/subproject/actions/workflows/deploy-homepage.yml) → **Run workflow** → **develop**은 공개 미리보기만 갱신합니다. 정식판을 다시 배포할 때만 **main**을 고릅니다. `main`의 앱 변경은 같은 워크플로가 자동으로 배포합니다. 더 최신인 앱 변경이 있으면 이전 후보를 정식판으로 전환하지 않습니다.
- **배포 전 확인:** 홈의 같은 사이트 프로젝트 링크가 모두 리디렉션 없이 열려야 합니다. 하나라도 실패하면 멈추므로, 해당 앱을 먼저 배포한 뒤 다시 실행합니다.
- **전환과 복구:** 업로드한 버전의 주소에서 한·영 홈페이지와 대표 정적 파일을 검증한 뒤 같은 버전을 정식판으로 전환합니다. 운영 확인에 실패하면 그 버전이 아직 운영 중일 때만 직전 버전을 복원합니다. 직접 되돌릴 때는 먼저 자동 배포를 끄고 진행 중인 실행을 확인합니다.
- **켜고 끄기:** 저장소 변수 `PUBLIC_DEVELOP_PREVIEW_ENABLED`, `PRODUCTION_DEPLOY_ENABLED`로 채널별 배포를 켜고 끕니다. 꺼도 이미 진행 중인 실행은 멈추지 않습니다.
- **권한:** GitHub 환경 `public-develop-preview`는 develop만, `production-workers`는 main만 허용합니다. 각 환경에 `CLOUDFLARE_ACCOUNT_ID` 변수와, 홈페이지 Worker만 편집할 수 있는 만료일 있는 `CLOUDFLARE_WORKER_TOKEN` 시크릿을 넣습니다. 미리보기 토큰도 정식판을 수정할 수 있습니다. 토큰은 `gh secret set CLOUDFLARE_WORKER_TOKEN -R yimsemin/subproject -e <환경>`의 대화형 입력으로 등록하고, 채팅이나 로그로 전달하지 않습니다.

로컬에서 Workers 빌드를 확인하려면 저장소 루트에서 실행합니다. Wrangler는 [공용 배포 도구](../.github/actions/static-worker-release/action.yml)의 `WRANGLER_VERSION`과 같은 버전을 씁니다.

```sh
npm run build:workers
npm exec --yes --package wrangler@4.171.0 -- wrangler dev --local --ip 127.0.0.1 --port 8787
```

다른 터미널에서 `node scripts/check-workers-preview.mjs http://127.0.0.1:8787`을 실행합니다. 운영 응답을 확인할 때는 운영 배포와 같은 커밋의 Workers 빌드를 사용하고 검사 주소를 `https://subproject.kr/`로 지정합니다.

### 공용 배포 도구

정적 파일을 중심으로 배포하는 독립 제품은 [공용 배포 도구](../.github/actions/static-worker-release/package.mjs)를 씁니다. 배포 대상 선택, 패키지 검사, 미리보기 게시, 원본 대조, 정식 전환과 실패 시 복구를 이 도구가 맡습니다. 각 저장소에는 앱 고유의 설정만 두고 배포 절차를 복사하지 않습니다.

- 각 저장소는 `scripts/release.config.mjs`를 두고 `select`, `package`, `publish` 단계에 `config`로 전달합니다. 항목은 도구의 주석을 따릅니다. `blockplan`의 설정만 아직 공용 배포 도구의 앱 목록에 있습니다.
- 저장소의 워크플로는 `yimsemin/subproject/.github/actions/static-worker-release@main`을 지정해 항상 최신 도구를 씁니다. `main`에 병합한 도구 변경은 다음 배포부터 모든 저장소에 적용되므로, 병합하기 전에 각 앱의 빌드로 확인합니다.
- 패키지를 만들 때 [앱 공통 기준](app-standard.md)의 공용 코드 버전, 보안 헤더, 언어 화면, 검색 정보를 검사합니다. `blockplan`에는 아직 적용하지 않습니다.
- Wrangler 버전은 액션이 정합니다. 워크플로는 배포 자격 증명이 없는 단계에서 `mode: wrangler`를 먼저 실행합니다. 다른 배포 스크립트를 쓰는 저장소는 `mode: shared`로 공용 코드 버전만 확인합니다.
- 게시할 때 패키지의 모든 파일을 원본과 대조합니다. 하나라도 다르면 정식판으로 전환하지 않습니다.
- 앱을 바꾼 `main` 푸시의 검사가 실패한 뒤 테스트만 고쳐 다시 푸시하면 자동 배포 대상에서 빠집니다. 이때는 `main`에서 CI를 수동 실행합니다.

### 번들 없이 배포하는 앱의 공통 기준

FinalPPTX와 FinalHWPX처럼 소스 파일을 그대로 배포하는 앱에는 다음 기준을 함께 적용합니다. 설정에 `preset: "source"`를 적어 공통 기준을 불러오고 차이만 더합니다. 배포할 파일 목록과 앱 동작 검증은 각 저장소가 맡습니다.

| 항목 | 공통 기준 | 앱별 차이 |
| --- | --- | --- |
| 최상위 | `index.html`, `CHANGELOG.md`, `THIRD_PARTY_NOTICES.md`, `LICENSE`, 아이콘(`.ico`, `.png`, `.svg`) | 없음 |
| 폴더 | `src/`, `vendor/`의 웹 파일과 `LICENSE` | HWPX는 `runtime/` 추가 |
| 예외 형식 | 그 밖의 형식은 거부 | HWPX는 `src/`의 `.py`, `runtime/python_stdlib.zip`, `vendor/wheels/`의 `.whl`. PPTX는 외부 라이브러리의 라이선스·소스 파일 7개 |
| 필수 파일 | `index.html`, `CHANGELOG.md`, `THIRD_PARTY_NOTICES.md`, `index.html`이 `src`·`href`로 가리키는 앱 파일 | HWPX는 Pyodide 실행 파일 5개와 wheel 3종(종류별 1개) |

허용된 위치에 파일을 추가하거나 이름을 바꿀 때는 앱 저장소만 고칩니다. 새 폴더·형식이나 외부 실행 파일의 이름이 필요하면 앱 저장소의 `scripts/release.config.mjs`와 이 표를 함께 고칩니다. 공통 기준을 바꿀 때만 공용 배포 도구를 고칩니다.

## 배포 정책 적용과 인계

공개 미리보기가 열리는 것, GitHub Actions 검사가 통과하는 것, 해당 브랜치에서 실제 배포되는 것은 따로 확인합니다. 배포한 뒤에는 서비스마다 아래 동작을 확인합니다.

| 대상 | 확인할 동작 |
| --- | --- |
| 홈페이지 | 한국어·영어 화면과 공용 정적 파일이 검증한 버전과 일치하고, 미리보기 갱신이 정식판을 바꾸지 않는지 |
| FinalPPTX, FinalHWPX | 파일을 열어 정보를 표시하고, 정리한 파일을 내려받는지 |
| EstiPDF, Uthabiti, BlockPlan | EstiPDF는 PDF 출력, Uthabiti는 예시 계산, BlockPlan은 샘플 가져오기·내보내기 |
| TrackTXT | 인증정보 없이 공개 예제로 API가 응답하고, 캐시 격리와 요청 제한이 유지되는지 |
| 통합 도구 | 각 도구의 진입과 이전 탭·새 탭. 현재 운영 버전에 대응하는 VideoReady 자산이 빠지면 활성화하지 않습니다. |

**새 Worker의 자동 배포:** 담당 저장소의 로컬 검증을 마치고, develop 수동 배포가 정식 버전을 바꾸지 않는 것을 확인한 뒤 켭니다. `main`의 코드 병합에서 자동 배포가 한 번 성공하고, 문서 변경은 재배포하지 않으며, 장애 때 같은 Worker만 복구할 수 있으면 적용이 끝난 것입니다.

**인수인계:** 먼저 위 운영 지도에서 소유 저장소와 Worker를 찾고, 해당 저장소의 README와 Actions를 확인합니다. 수정할 저장소의 AGENTS와 Git 훅을 따릅니다. 검증 증거는 PR/Actions와 Cloudflare Deployments에 두고, 문서에 최신 버전 ID나 일회성 작업 상태를 복제하지 않습니다. 정식·미리보기 중 어느 쪽이 영향을 받았는지, 실패 시 되돌릴 버전과 사용자 조치가 있는지는 배포 결과에 남깁니다.

**권한과 운영:** 새 배포가 필요한 Worker만 편집하도록 토큰 범위를 제한합니다. 같은 Worker의 두 환경에서 토큰을 공유하더라도 GitHub 환경의 브랜치 제한은 유지합니다. 필요한 등록은 저장소·환경·만료일별로 정리해 한 번에 요청합니다. 토큰 만료 또는 폐기는 새 배포를 멈추지만 현재 서비스는 중단시키지 않습니다. 교체 때에는 새 값의 등록과 실제 실행을 확인한 뒤 이전 토큰을 폐기합니다. 공통 요건과 재사용 여부는 여기서 관리하되, 패키징·도구별 검사·복구 기록은 해당 저장소에서 관리합니다.

## robots.txt

`subproject.kr` 전체의 `robots.txt`는 이 저장소의 [빌드 스크립트](../scripts/build.mjs)가 한곳에서 만듭니다. 도구 저장소에는 두지 않습니다.

| 대상 | 허용 범위 |
| --- | --- |
| AI 학습용 로봇 | 홈(`/`, `/en/`, 예전 링크 `/?lang=…`), `/tools/` 아래, `robots.txt`와 `sitemap.xml` |
| 검색 로봇, 사용자 요청으로 읽는 로봇 | 전체 |

학습용 로봇 목록은 각 업체의 공식 크롤러 문서와 [ai.robots.txt](https://github.com/ai-robots-txt/ai.robots.txt)로 확인합니다. 검색용·사용자 요청용 로봇은 넣지 않습니다. `__usage_ai-training`은 로봇 이름이 아니라 학습 이용 의사를 밝히는 [공용 토큰](https://developers.google.com/search/blog/2026/10/ai-training-control)입니다.

`robots.txt`는 요청일 뿐 접근을 막지 않으며 Cloudflare 설정과 함께 맞춰야 합니다. AI 봇 정책이 학습용 로봇을 차단하면 허용 경로도 403이 되고, 관리형 `robots.txt`가 켜져 있으면 Cloudflare 규칙이 이 파일 앞에 붙습니다. 허용 범위 밖의 차단은 WAF 사용자 규칙이 맡습니다. 로봇 목록이나 허용 범위를 바꾸면 WAF 규칙도 함께 바꿉니다.

## 기존 서브도메인

예전 서브도메인 여덟 개는 전용 Worker `subproject-legacy-redirects`([코드](../deploy/legacy-redirects/worker.mjs))가 처리합니다. 호스트마다 프록시된 A 레코드와 Worker 라우트를 Cloudflare에서만 관리하고, Wrangler 설정에는 넣지 않습니다.

- **공개 화면:** 2027-01-01 00:00 KST 전까지 등록된 GET·HEAD 경로를 쿼리와 함께 새 주소로 307 연결합니다. 그 뒤에는 라우트를 제거할 때까지 410을 반환합니다. 등록되지 않은 경로는 404입니다.
- **TrackTXT의 기존 API와 안내 문서:** 새 API를 안내하는 410을 반환합니다.
- 기존 서브도메인의 브라우저 저장 데이터는 새 주소로 이동하지 않습니다.
- 코드를 바꾸면 `node --test deploy/legacy-redirects/worker.test.mjs`를 실행합니다. 문제가 생기면 해당 호스트의 연결만 되돌립니다.
