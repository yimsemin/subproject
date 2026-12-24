# subproject.kr 운영 지도와 전환 기록

## 현재 운영 지도

| 공개 경로 | 소스 저장소 | 운영 Worker |
| --- | --- | --- |
| `/`, `/en/`, `/_shared/*`, `/subproject/*` | `subproject` | `subproject` |
| 등록된 `/tools/<slug>/` (TrackTXT 제외) | `subproject-tools`의 `README.md` | `subproject-tools` |
| `/tools/tracktxt/`와 하위 API | `tracktxt` | `subproject-tracktxt` |
| `/blockplan/` | `blockplan` | `blockplan` |
| `/estipdf/` | `estiPDF` | `estipdf` |
| `/uthabiti/` | `uthabiti` | `uthabiti` |
| `/hwpx` · `/hwpx/` | `_finalhwpx` | `finalhwpx` |
| `/pptx/` | `_finalpptx` | `finalpptx` |

도구 모음에서 함께 배포하는 경로는 `subproject-tools`의 `tools/<slug>/tool.json` 등록 규칙을 따릅니다. `/tools`와 `/tools/`는 별도 목록이 아니라 홈으로 이동합니다. TrackTXT의 정확한 하위 경로는 자체 Worker가 우선하며, 슬래시만 없는 주소는 상위 도구 Worker가 넘겨 줍니다. 포트폴리오에 비공개 도구나 내부 편집기 링크를 새로 공개하지 않습니다.

기존 서브도메인 종료 일정과 예외는 [기존 도메인 리디렉션 운영](../deploy/legacy-redirects/README.md)을 따릅니다.

## 검증 역할 분담

홈페이지 변경은 작업 브랜치에서 로컬로 검사합니다. 수동 미리보기는 빌드·패키지와 실제 접속을 확인합니다. 정식 배포는 게시 직전에 실제 배포 커밋의 빌드와 핵심 테스트를 한 번 실행합니다. 공용 배포 액션이나 `ci.yml`을 바꾸는 `main` 대상 PR에서는 배포 액션의 회귀 테스트를 실행합니다.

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

위 표가 공통 목표입니다. 자동 배포는 Worker별 검증을 끝낸 뒤 활성화합니다. 실제 실행 방법과 활성화 조건은 [홈페이지 배포 안내](../deploy/preview-gateway/automation/README.md)를 참고하고, 각 도구의 빌드와 호환성 확인은 담당 저장소 문서를 따릅니다. 같은 Worker의 앱 배포를 GitHub Actions와 Cloudflare Git 연동 양쪽에 켜지 않습니다.

1. 작업 PR과 담당 저장소의 검사를 통과한 커밋을 확인합니다. 앱 버전 배포에서 DNS, Route 및 기존 Pages는 변경하지 않습니다.
2. 운영에 올리기 직전 Cloudflare에서 대상 Worker와 현재 100% 버전을 확인합니다. 해당 버전을 복구 후보로 기록하고, 프리뷰에서 해당 공개 경로와 이웃 경로를 확인합니다.
3. `subproject-tools`는 도구가 한 번에 배포·복구됩니다. VideoReady가 참조하는 파일 경로가 바뀌는 경우 `subproject-tools`의 `docs/release-assets.md`를 따라 기존 탭과 새 탭을 두 방향으로 확인합니다.
4. 정확히 검증한 버전만 활성화합니다. 배포 후 현재 버전과 주요 공개 링크를 확인합니다. 실패하면 **같은 Worker의 검증된 복구 버전**으로만 되돌리고 동일한 링크를 다시 확인합니다. 일상적인 파일 변경 복구를 위해 도메인 연결을 해제하지 않습니다.

운영 기록에는 커밋·Worker·활성 버전·검증 시각·복구 후보를 남깁니다. 비밀값은 넣지 않습니다.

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

정책 적용은 기존 서비스 이전과 별개입니다. 공개 미리보기 주소가 열리는 것, GitHub Actions 검사가 통과하는 것, 해당 브랜치에서 실제 배포되는 것은 따로 확인합니다.

| 적용 순서 | 대상 | 추가 확인 |
| --- | --- | --- |
| 기준 | 홈페이지 | 한·영과 공용 정적 파일이 검증한 버전과 일치하고 미리보기 갱신이 정식판을 바꾸지 않아야 합니다. |
| 일반 서비스 | FinalPPTX, EstiPDF, Uthabiti, BlockPlan | 검사는 병렬로 준비하고 활성화는 Worker별로 합니다. PPTX 파일 정보 표시, EstiPDF PDF 출력, Uthabiti 예시 계산, BlockPlan 샘플 가져오기·내보내기로 확인합니다. 기존 미리보기 안내를 보존하고 무관한 기능 변경을 함께 승격하지 않습니다. |
| 특수 배포 | TrackTXT, 통합 도구 | TrackTXT는 인증정보 없이 공개 예제로 API를 검사하고 캐시 격리·요청 제한을 보존합니다. 통합 도구는 각 진입점과 이전 탭·새 탭을 검증하고, 현재 운영 버전에 대응하는 완전한 VideoReady 자산 없이 활성화하지 않습니다. |

**적용 완료 기준:** 담당 저장소의 로컬 검증을 마치고, 공개 develop 수동 배포가 정식 버전을 바꾸지 않으며, main의 정상 코드 병합에서 자동 배포가 실제로 한 번 성공해야 합니다. 문서 변경은 재배포하지 않고, 장애 때 같은 Worker만 복구할 수 있어야 합니다. 첫 main 자동 반영을 확인하기 전에는 ‘설정 완료, 자동 실행 미확인’으로 구분합니다.

**인수인계:** 먼저 위 운영 지도에서 소유 저장소와 Worker를 찾고, 해당 저장소의 README와 Actions를 확인합니다. 수정할 저장소의 AGENTS와 Git 훅을 따릅니다. 미리보기나 배포를 직접 열어 보는 데 에이전트는 필요하지 않습니다. 검증 증거는 PR/Actions와 Cloudflare Deployments에 두고, 문서에 최신 버전 ID나 일회성 작업 상태를 복제하지 않습니다. 정식·미리보기 중 어느 쪽이 영향을 받았는지, 실패 시 되돌릴 버전과 사용자 조치가 있는지는 배포 결과에 남깁니다.

**권한과 운영:** 새 배포가 필요한 Worker만 편집하도록 토큰 범위를 제한합니다. 같은 Worker의 두 환경에서 토큰을 공유하더라도 GitHub 환경의 브랜치 제한은 유지합니다. 필요한 등록은 저장소·환경·만료일별로 정리해 한 번에 요청합니다. 토큰 만료 또는 폐기는 새 배포를 멈추지만 현재 서비스는 중단시키지 않습니다. 교체 때에는 새 값의 등록과 실제 실행을 확인한 뒤 이전 토큰을 폐기합니다. 공통 요건과 재사용 여부는 여기서 관리하되, 패키징·도구별 검사·복구 기록은 해당 저장소에서 관리합니다.

## 운영 버전 조회

현재 활성 버전과 직전 배포는 Cloudflare Deployments 또는 `wrangler deployments list --name <worker>`에서, 특정 배포의 커밋과 검증 결과는 해당 GitHub Actions 실행에서 확인합니다. 복구 직전에는 현재 100% 버전을 다시 조회합니다. 이전 시점의 버전 ID는 아래 전환 이력에서만 참고합니다.

## Develop 미리보기

공용 주소에 연결된 경로와 공개·검증 기준은 [미리보기 운영 기준](../deploy/preview-gateway/README.md)을 따릅니다.

## robots.txt

`subproject.kr` 전체의 `robots.txt`는 이 저장소의 [빌드 스크립트](../scripts/build.mjs)가 한곳에서 만듭니다. 도구 저장소에는 두지 않습니다.

| 대상 | 허용 범위 |
| --- | --- |
| AI 학습용 로봇 | 홈(`/`, `/en/`, 예전 링크 `/?lang=…`), `/tools/` 아래, `robots.txt`와 `sitemap.xml` |
| 검색 로봇, 사용자 요청으로 읽는 로봇 | 전체 |

학습용 로봇 목록은 각 업체의 공식 크롤러 문서와 [ai.robots.txt](https://github.com/ai-robots-txt/ai.robots.txt)로 확인합니다. 검색용·사용자 요청용 로봇은 넣지 않습니다. `__usage_ai-training`은 로봇 이름이 아니라 학습 이용 의사를 밝히는 [공용 토큰](https://developers.google.com/search/blog/2026/10/ai-training-control)입니다.

`robots.txt`는 요청일 뿐 접근을 막지 않으며 Cloudflare 설정과 함께 맞춰야 합니다. AI 봇 정책이 학습용 로봇을 차단하면 허용 경로도 403이 되고, 관리형 `robots.txt`가 켜져 있으면 Cloudflare 규칙이 이 파일 앞에 붙습니다. 허용 범위 밖의 차단은 WAF 사용자 규칙이 맡습니다. 로봇 목록이나 허용 범위를 바꾸면 WAF 규칙도 함께 바꿉니다.

## 이전 기록

2026-12-05: 운영 Worker의 이름만 `subproject-root`에서 `subproject`로 변경했습니다. 동일 Worker의 커스텀 도메인, 운영 및 복구 버전은 유지했습니다. `subproject-root-preview`는 기존 격리 검증용이며 운영 대상이 아닙니다.

아래는 2026년 12월 3일의 전환 이력입니다. 당시 버전, 구주소, Pages 복구 절차를 현재 운영값으로 사용하지 않습니다. 개별 앱의 기존 Pages 프로젝트 8개는 12월 5일에 종료했습니다. 별도로 보존한 루트 Pages 프로젝트 `subprojectkr`는 정식 도메인에 연결되어 있지 않습니다. 현재 운영 장애는 위의 Worker 버전 복구 절차를 따릅니다.

### 전환 기준점

| 대상 | 확인 결과 |
| --- | --- |
| 운영 루트 | `subproject.kr` → 프록시된 `subprojectkr.pages.dev`. Pages 운영은 `main`, `npm run build` → `dist`. |
| 기존 도구 주소 | Wakeup, Uthabiti, TrackTXT는 각각 프록시된 별도 Pages 연결을 유지한다. |
| Zone 경로 | 사전 점검 당시 Workers Route와 Single Redirects가 없었다. 작업 직전 다시 확인한다. Bulk Redirects, Page Rules, 앱 내부 동작을 이 결과로 단정하지 않는다. |
| 격리 검증 | `subproject-root-preview`는 운영 도메인이나 Route에 연결하지 않는다. 운영 주소의 한국어·영어 화면 및 맞춤 404를 브라우저에서 확인했다. 격리 버전에서 `scripts/check-workers-preview.mjs`로 HTTP 9건을 통과했다. |

### 단계와 중단 기준

1. **배포 기반만 이전한다.** 새로운 Worker 버전에서 기존 `/`·`/en/`과 사이트맵·정적 파일·리디렉션·맞춤 404가 동일해야 한다. 이 단계에서 언어 쿼리나 도구 경로를 함께 바꾸지 않는다.
2. **운영 Route 시험.** 적용 직전 Pages Custom Domain, DNS 레코드와 프록시 설정, Routes, 기존 규칙, 현재 운영 커밋을 기록한다. 별도 승인 후에만 정확한 호스트 `subproject.kr/*`를 지정하고 기존 Pages 도메인과 DNS는 그대로 둔다. 실제 도메인의 핵심 URL과 기존 도구 두 곳 이상을 확인한다. 예상과 다른 상태, 페이지, 링크가 하나라도 확인되면 이번에 추가한 Route를 제거하고 Pages로 복구됐는지 확인한다.
3. **최종 연결 이전.** 임시 Route 시험 통과와 별도 승인 후에만 Worker Custom Domain 연결을 검토한다. 기존 Pages 프로젝트와 되돌릴 DNS 설정은 보존한다. 최종 연결 이후 문제가 나면 Worker Custom Domain을 제거하고 기록한 Pages 연결과 DNS를 복구한다.
4. **주소 구조 변경은 별도 배포로 한다.** 영어는 `?lang=en`으로 통일하되 첫 응답부터 영어 HTML이어야 한다. 기존 `/en/`은 302부터 검증하며 다른 쿼리 값을 보존한다. 언어 캐시가 섞이지 않고 검색 메타데이터가 새 주소를 가리키면 안정화 이후 영구 연결을 검토한다.
5. **도구는 하나씩 전환한다.** 새 주소의 새로고침, 공유 주소, 구주소 연결을 도구별로 확인한다. Wakeup은 설치·오프라인 범위·작은 창 타이머·단축키까지, Uthabiti는 Enka API까지 검증한다. 기존 설치본 또는 외부 API 사용자가 있으면 HTML 리디렉션을 일괄 적용하지 않는다.

운영 반영을 확인할 때는 PR·커밋, Worker 버전, 적용한 도메인/Route, 확인 시각과 복구 결과를 이 문서에 업데이트한다. 비밀값과 토큰은 적지 않는다.

### 운영 전환 결과

- 2026-12-03: 루트 `subproject.kr`을 정적 Worker `subproject-root`의 Custom Domain으로 등록했다. 운영 버전은 `92650c89-bde7-4862-aed0-e7619184454a`이며 첫 작업 범위는 기존 `/`와 `/en/` 호환 이전이다.
- 기존 CNAME과 충돌해 직접 등록과 Wrangler 교체 방식은 적용되지 않았다. Pages 프로젝트의 루트 도메인 연결을 제거하니 기존 Pages CNAME도 제거됐고, 새 Worker에 루트 도메인을 등록했다. Pages 프로젝트 `subprojectkr`와 이전 배포, 메일 레코드, 도구들의 서브도메인은 유지했다.
- 루트의 한국어·영어·맞춤 404와 Wakeup·Uthabiti의 기존 주소 동작을 확인했다. `robots.txt`는 Cloudflare가 관리 규칙을 추가하므로 프리뷰와 바이트 일치 대신 사이트맵 및 의도한 수집 규칙이 유지되는지 확인한다.
- 복구가 필요하면 새 Worker에서 루트 Custom Domain을 제거하고, Pages 프로젝트에 `subproject.kr` 도메인을 다시 연결한다. Pages가 CNAME을 만들지 않았으면 프록시된 CNAME `subproject.kr` → `subprojectkr.pages.dev`를 복원한다. 기존 Pages 프로젝트를 삭제하지 않는다.
- 영어 쿼리 전환과 도구 경로 연결은 이번에 적용하지 않았다. 언어 전환 전에는 Worker를 실행하는 루트 요청량과 요금제 한도를 확인한다.

### 영어 주소 전환

- 2026-12-03: 현재 운영 Worker에 영어 쿼리를 제공하는 버전 `54728a46-6323-488e-a639-0717e43c5cfc`를 배포했다. Workers 요청량 검토 시 최근 24시간 계정 전체 요청은 약 3,290건, 기존 Worker 호출은 13건이었다. 루트 매칭 요청도 Worker 한도에 포함되므로 요청량이 크게 변하면 여유를 다시 확인한다.
- 공개 영어 정본은 `/?lang=en`이다. 구주소는 다른 쿼리를 보존하는 302로 시작한다. 운영 응답이 안정된 뒤에만 영구 연결을 검토한다.
- 영어 기능만 되돌릴 때는 루트 DNS를 건드리지 않고, 같은 운영 Worker의 이전 정적 버전 `92650c89-bde7-4862-aed0-e7619184454a`를 다시 배포한다. DNS·Pages 복구는 도메인 연결 자체를 되돌릴 때만 사용한다.

### 루트 도구 경로 정규화

- 2026-12-03 13:03 UTC 기준: 루트 Worker `subproject-root`는 버전 `4a716681-ff06-4f52-9244-d981fe2b254e`를 100% 운영한다. [경로 변경 PR #40](https://github.com/yimsemin/subproject/pull/40) 및 [운영 반영 PR #41](https://github.com/yimsemin/subproject/pull/41)을 포함한다.
- 슬래시가 없는 정확한 경로의 요청(`/pptx?lang=en&tag=1&tag=2`, `/tools?lang=en`)은 각각 슬래시가 붙은 주소로 307 응답하며 쿼리를 보존했다. `/pptx/`는 200, 이웃 경로 `/pptx-neighbor`는 404였다. `/`와 `/?lang=en`은 200이며 영어 응답은 영어임을 확인했다. 옛 영어 주소 `/en/?tag=1`은 쿼리를 보존하는 302를 유지했다.
- 공용 런처 스크립트 `/_shared/launcher/v1.js`와 목록 `/_shared/launcher/tools-v1.json`은 200이었다. 이는 공용 파일의 제공만 의미하며, 아직 실제 도구 화면에서 런처를 켜지 않았다.
- 새 경로 정규화 코드만 되돌릴 때는 루트 Worker에서 이전 버전 `54728a46-6323-488e-a639-0717e43c5cfc`를 복구한 뒤 한국어·영어·옛 영어 주소를 확인한다. DNS와 개별 도구 Route는 그대로 둔다.

### _최종.pptx 경로 전환

- 2026-12-03: 독립 저장소의 _최종.pptx를 [새 공개 주소](https://subproject.kr/pptx/)에 연결했다. Zone의 `subproject.kr/pptx/*` 경로만 `subproject-pptx`로 보낸다. 연결 당시 Worker 버전은 `96694740-155f-4544-952c-a689568754d0`이다. 소스는 `_finalpptx`의 개발 PR #85와 운영 반영 PR #86에서 확인한다.
- 새 주소에서 앱과 WASM 파일의 응답을 확인하고, 로컬에서는 노트가 든 PPTX를 정리해 내려받은 뒤 다시 여는 작업을 확인했다. DV 동영상 변환은 이 전환의 검증 범위에 포함하지 않았다.
- 기존 공개 주소 `https://pptx.subproject.kr/`는 당시 계속 응답했다. DNS는 변경하지 않았고, 구주소를 새 주소로 리디렉션하지 않았다.
- 문제가 생기면 Zone에서 **이번에 추가한 `subproject.kr/pptx/*`만** 제거한다. 루트 Custom Domain, `/tools/`, 기존 PPTX 호스트는 변경하지 않는다. 구주소에 직접 접속해 정상 동작하는지 재확인한다.

### VideoReady 도구 모음 전환

- 2026-12-03 13:04 UTC 기준: 도구 모음 Worker는 버전 `e7e44b1d-6552-4668-93e8-287f9fe56782`를 100% 운영한다. [VideoReady 영어 화면](https://subproject.kr/tools/videoready/?lang=en)과 당시 카탈로그 `/tools/`는 200이었다. VideoReady의 HTML, 기본 JavaScript와 AAC 대체 인코더 청크가 검증한 빌드와 일치하며 이 도구에 한정된 WASM 보안 정책도 확인했다.
- 미리보기에서는 실제 동영상으로 웹·CLI 변환을 시험했다. 운영 전환 뒤에는 응답, 배포 파일과 보안 헤더를 확인했으며 전체 동영상 변환을 다시 수행하지는 않았다.
- 기존 VideoReady 주소 `https://videoready.subproject.kr/`, Wakeup과 Simple Light, _최종.pptx의 새 주소와 구주소가 모두 계속 응답했다. `subproject-tools`의 PR #7과 #8 반영 후 원본 `main`이 조상으로 남았음을 확인했다. 원본의 71개 커밋을 보존했다.
- 도구 모음 배포에 문제가 생기면 그 Worker만 이전 버전 `59b43cf3-60ba-4fcb-ad68-93d77f657513`로 복구한다. 루트와 _최종.pptx 라우트 및 기존 도구 호스트는 변경하지 않는다. 복구 후 카탈로그·Wakeup·Simple Light와 VideoReady 구주소를 다시 확인한다.

### BlockPlan·EstiPDF 편집기 경로 전환

- 소개 페이지나 iframe이 아니라 정적 자산을 각 경로에서 제공하는 실제 편집기다. 소스는 `blockplan`의 개발 PR #35와 운영 PR #36, `estiPDF`의 개발 PR #28과 운영 PR #29에 반영했다. 앞선 방식의 BlockPlan #34와 EstiPDF #27은 채택하지 않았다.
- BlockPlan은 IndexedDB `blockplan` 버전 1의 `draft/current`로 임시 도면을, EstiPDF는 `estipdf.sheet`로 회사 시트 설정을 저장한다. 이 저장 키는 이름 충돌을 피하기 위한 것이며, 같은 출처의 앱 사이의 접근 권한을 분리하지 않는다. 이전 서브도메인에 있는 브라우저 저장 데이터는 새 경로로 자동 이전하지 않는다.
- 프리뷰에서는 개인 데이터 없이 합성 자료로 BlockPlan 도면의 새로고침 후 복구, EstiPDF의 새로고침과 저장 설정 재열기를 확인했다. 기존 Pages와 DNS는 유지하고, 기존 서브도메인 리디렉션이나 포트폴리오 공개 설정 변경은 이 전환에 넣지 않는다.

2026-12-03 14:13 UTC 기준으로 두 편집기의 운영 응답을 확인했다. 루트 Worker `subproject-root`는 버전 `f759e962-39f0-44e5-8b72-b4d57be346d0`를 100% 운영한다. [루트 경로·수집 규칙 변경 PR #46](https://github.com/yimsemin/subproject/pull/46), [운영 반영 PR #47](https://github.com/yimsemin/subproject/pull/47)에서 변경 내용을 확인한다.

| 편집기 | 연결한 Zone Route와 대상 | 운영 검증 |
| --- | --- | --- |
| [BlockPlan](https://subproject.kr/blockplan/) | `subproject.kr/blockplan/*` → `subproject-blockplan`, 버전 `697e61ac-e6fc-4087-bba6-e46a23ac06ce` | 편집기와 도면 설정에 쓰는 별도 HTML, WASM이 검증한 빌드와 일치했다. 슬래시 없는 주소와 .html 구주소는 중복 쿼리 값을 보존하는 307, 이웃 경로는 404였다. |
| [EstiPDF](https://subproject.kr/estipdf/) | `subproject.kr/estipdf/*` → `subproject-estipdf`, 버전 `cf17719a-4e07-40cf-b94f-ca4d21060486` | `/estipdf/?tool=setup`과 안내 문서가 검증한 빌드와 일치했고, Markdown·OTF 응답 형식과 Google Sheets에 한정된 연결 정책, `no-referrer`·`noindex`를 확인했다. `_headers` 설정 파일은 공개되지 않았다. 슬래시 없는 주소는 중복 쿼리 값을 보존하는 307, 이웃 경로는 404였다. |

- 기존 BlockPlan 주소 `https://blockplan.subproject.kr/`와 EstiPDF 주소 `https://estipdf.subproject.kr/`, Wakeup은 계속 응답했다. EstiPDF의 기존 Pages 운영·프리뷰 배포와 링크를 유지했다.
- `/estipdf/` 수집 제한과 `ai-guide.md` 예외는 [robots.txt](#robotstxt)를 따른다.
- 편집기 연결을 되돌릴 때는 문제 있는 앱의 정확한 Zone Route 한 건만 제거하고 기존 서브도메인 응답을 확인한다. 다른 편집기 Route, 루트 Custom Domain, Pages와 DNS는 건드리지 않는다. 루트 Worker 자체를 이전 버전 `c86f3068-d163-47f4-99e7-08fa8f1494d6`으로 되돌려야 한다면, 먼저 EstiPDF의 수집 규칙을 유지할 방법을 확인한다. 동일 규칙을 유지할 수 없다면 EstiPDF Route를 먼저 제거한다.

### TrackTXT·Uthabiti 전환

- 2026-12-03 14:34 UTC 전후: TrackTXT를 `/tools/tracktxt/`에서 별도 Worker에 연결했다. 새 주소와 구주소의 변환 API에서 실제 공개 Spotify 입력 응답을 확인했다. 구주소의 공유 주소와 API는 그대로 운영하며, TrackTXT 링크에는 영어 쿼리를 붙이지 않는다.
- 2026-12-03 14:39 UTC 전후: Uthabiti를 `/uthabiti/`에서 별도 Worker에 연결했다. 격리 환경에서 합성 입력으로 Enka 연결 동작을 시험했고, 운영에서는 별도로 승인받은 표본으로 업스트림 HTTP 200과 가져올 수 있는 응답을 확인했다. 포트폴리오 영어 목록의 Uthabiti 링크는 `?lang=en`을 전달한다.
- 두 서비스의 구주소와 DNS는 유지했고, 기존 주소에 리디렉션을 걸지 않았다. Uthabiti의 이전 서브도메인에 저장된 보유 장비와 스냅샷은 새 주소로 자동 이전되지 않으며, 이전 데이터는 기존 주소에서 열 수 있다. 문제가 생기면 해당 서비스의 정확한 Route 한 건만 제거하고 구주소를 확인한다. TrackTXT의 Route를 제거하면 `/tools/*`에 다시 매칭될 수 있으므로 카탈로그에서도 TrackTXT 링크를 구주소로 되돌려야 하는지 확인한다.

### 최종 카탈로그와 도구 모음 배포 검증

- 루트 Worker의 최종 운영 버전은 `4268a8dd-11c6-4a63-bcbd-c110249a9bee`다. 한국어·영어 카탈로그, 구 영어 주소의 쿼리 보존, Uthabiti·BlockPlan·EstiPDF의 슬래시 없는 주소, EstiPDF 수집 규칙을 확인했다. 이 배포만 되돌릴 때는 `0a572d6f-5d49-4f0d-bee4-4f7362dd7938`을 사용한다.
- 도구 모음 Worker의 최종 운영 버전은 `16b5989a-4182-447b-9ff8-99f6b953a377`이다. 이 배포만 되돌릴 때는 직전 운영 버전 `06315439-b100-4243-81bf-b0f2d048fa12`를 사용한다. 루트, 개별 도구 Route, 기존 주소를 변경하지 않는다.
- VideoReady 소스를 바꾸지 않았는데도 도구 모음 재빌드에서 JavaScript 파일 두 개의 이름이 달라졌다. 기존 탭이나 캐시에서 이전 모듈을 사용하다가 AAC 대체 인코더를 나중에 불러오면 이전 청크에서 404가 날 수 있다. 이전 운영의 두 모듈을 새 파일들과 함께 배포 버전에 넣고, 운영에서 기존·신규 모듈 네 개가 각각 운영 원본 및 검증 빌드와 일치하는지 SHA-256으로 확인했다. 파일명이 바뀐 원인은 확인하지 못했다.
- 다음 도구 모음 배포에서도 새 탭과 기존 탭이 참조하는 JavaScript를 각각 따라가 늦게 불러오는 청크까지 프리뷰에서 확인한 뒤 운영으로 전환한다. 이전 파일 제거는 이전 경로를 참조하는 탭과 캐시가 더 이상 영향을 받지 않는다고 확인한 뒤 검토한다.

### 최초 운영 도구 경로 검증 기록

아래는 당시 앱 경로의 배포 기준점이다. 포트폴리오 공개 링크는 이전에 이미 공개하던 도구의 주소만 갱신하며, BlockPlan·EstiPDF의 편집기 링크를 새로 노출하지 않는다.

| 도구 | 경로 | Zone Route → Worker | 확인 버전 |
| --- | --- | --- | --- |
| Wakeup | `/tools/wakeup/` | `subproject.kr/tools/*` → `subproject-tools` | `16b5989a-4182-447b-9ff8-99f6b953a377` |
| Simple Light | `/tools/simple-light/` | `subproject.kr/tools/*` → `subproject-tools` | 같은 버전 |
| VideoReady | `/tools/videoready/` | `subproject.kr/tools/*` → `subproject-tools` | 같은 버전 |
| _최종.pptx | `/pptx/` | `subproject.kr/pptx/*` → `subproject-pptx` | `96694740-155f-4544-952c-a689568754d0` |
| BlockPlan | `/blockplan/` | `subproject.kr/blockplan/*` → `subproject-blockplan` | `697e61ac-e6fc-4087-bba6-e46a23ac06ce` |
| EstiPDF | `/estipdf/` | `subproject.kr/estipdf/*` → `subproject-estipdf` | `cf17719a-4e07-40cf-b94f-ca4d21060486` |
| TrackTXT | `/tools/tracktxt/` | `subproject.kr/tools/tracktxt/*` → `subproject-tracktxt` | `c9c5f568-b282-4e54-9d4f-57cbe17ba6f6` |
| Uthabiti | `/uthabiti/` | `subproject.kr/uthabiti/*` → `subproject-uthabiti` | `5060fc33-2eb1-463c-bf8e-67d8d3798d8b` |

### 기존 도메인 리디렉션 전환

2026-12-05 KST에 기존 앱 서브도메인 8개를 전용 리디렉션 Worker로 전환했습니다. 각 호스트의 프록시된 A 레코드와 정확한 Worker 라우트만 연말까지 유지합니다. 주소별 동작과 검증은 [기존 도메인 리디렉션 운영](../deploy/legacy-redirects/README.md)을 따릅니다.

- 2026-12-05: 독립 서비스의 Worker 이름을 blockplan, estipdf, uthabiti, finalpptx로 정리했습니다. 운영 공개 주소와 배포는 변경하지 않았습니다.
