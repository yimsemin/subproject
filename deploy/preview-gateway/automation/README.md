# Develop 미리보기 자동 갱신 초안

여기 있는 `.yml.example`은 실행되지 않는 설치 예시다. 아직 GitHub Actions, 환경, Cloudflare 자격증명을 연결하지 않았다. 실패한 빌드는 이미 공개된 미리보기를 바꾸지 않는다. 공용 주소를 연결하는 Worker의 새 배포와 운영 승격은 이 워크플로의 범위가 아니다.

## 활성화 순서

1. 아래 표의 저장소마다 `node scripts/prepare-develop-preview.mjs <작업용 출력 폴더>`를 구현하고 기존 검사와 공개용 패키징을 묶는다. 패키지는 `assets/`, `wrangler.preview.json`, 필요한 Worker 모듈만 포함한다. 워크플로가 `source-commit.txt`를 기록한다. 테스트·내부 문서·소스맵·계정 자료와 자격증명은 출력 폴더에 넣지 않는다.
2. Cloudflare에서는 해당 Worker만 대상으로 한 **Individual Workers Editor** 토큰을 만든다. 이 권한은 그 Worker의 운영 버전을 변경할 수도 있으므로 **미리보기 전용 권한으로 해석하지 않는다**. 전체 계정 편집, DNS, KV/R2 권한은 부여하지 않는다. 정적 자산 업로드까지 개별 권한으로 가능한지 먼저 한 Worker에 검증한다.
3. 해당 저장소의 GitHub Environment `public-develop-preview`를 만들고 deployment branches/tags를 **브랜치 `develop`만** 허용한다. 브랜치 정책이 실제 적용된 것을 확인한 뒤 그 환경에만 `CLOUDFLARE_PREVIEW_TOKEN` 시크릿과 `CLOUDFLARE_ACCOUNT_ID` 변수를 넣는다. 저장소 전체 시크릿으로 대체하지 않는다. 비공개 저장소에서 환경·브랜치 제약을 사용할 수 없으면 자동 배포를 활성화하지 않는다.
4. 재사용 워크플로는 subproject의 `.github/workflows/develop-preview-reusable.yml`에 둔다. 검토한 동일 커밋 SHA를 각 저장소의 호출용 예시 두 곳에 넣고 호출용 파일을 `.github/workflows/public-develop-preview.yml`로 추가한다. 이 커밋에는 `deploy/preview-gateway/automation/dispatch.mjs` 정책 파일도 함께 있어야 한다. `secrets: inherit`는 쓰지 않는다.
5. 한 저장소에서 검사 실패 시 미리보기 유지, 성공 시 기존 이름 있는 Preview 갱신, 공용 주소의 핵심 흐름, main·PR에서 미실행, Cloudflare 운영 버전·라우트 유지까지 확인한다. 그 뒤 다른 저장소로 적용한다. 실제 설치가 끝날 때까지 README에는 수동 갱신 상태로 표기한다.

## 적용 단위

| 저장소 | Worker | 검사 및 패키저에서 필요한 작업 |
|---|---|---|
| subproject | subproject | 홈페이지 패키저 구현·로컬 검사 완료. 영어 모듈과 정적 자산만 포함하며 공용 주소 Worker는 포함하지 않는다. |
| subproject-tools | subproject-tools | Simple Light·VideoReady 잠금 파일 기반 설치와 테스트, 통합 검사. Wakeup·Simple Light·VideoReady의 마운트 및 서비스 워커 범위를 확인한다. |
| _finalpptx | finalpptx | 잠금 파일 기반 설치, 제품 검사와 마운트 빌드. 기존 PPTX 공개 파일 명세를 사용한다. |
| blockplan | blockplan | 검사를 통과한 마운트 빌드만 패키징한다. 실제 견적·배치 파일이나 고객 데이터는 사용하지 않는다. |
| EstiPDF | estipdf | 테스트 PDF만 사용하고 마운트 빌드·정적 파일을 패키징한다. |
| uthabiti | uthabiti | 테스트와 마운트 빌드 후 일반 사용자 화면만 패키징한다. 내부 화면 및 실제 사용자 데이터 제외. |
| tracktxt | subproject-tracktxt | 변환 기능, 미리보기 전용 캐시 이름과 호출 제한 검증. 정책에서 실제 미리보기 바인딩을 명시적으로 허용하기 전에는 자동화하지 않는다. |

Cloudflare 테스트용 접속 주소는 공용 미리보기 주소로 안내한다. 워크플로에는 프로덕션 승격·라우트 변경·시크릿 업로드·PR 실행이 없지만, 코드와 패키지에 운영 자료가 없다는 것은 병합 전에 별도로 검토한다.

참고: [Cloudflare Preview CI 예시](https://developers.cloudflare.com/workers/previews/examples/), [리소스 격리](https://developers.cloudflare.com/workers/previews/resources/), [GitHub 배포 환경](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments).
