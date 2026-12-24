# 홈페이지 배포와 복구

[공통 배포 정책](../../../docs/cloudflare-cutover.md#배포와-복구)이 판단 기준이다. 이 문서는 홈페이지 Worker `subproject`를 실행하는 방법만 다룬다. 공용 미리보기 라우터 `develop`는 별도 Worker이며 이 워크플로가 변경하지 않는다.

## 실행

- [Deploy homepage](https://github.com/yimsemin/subproject/actions/workflows/deploy-homepage.yml) → **Run workflow** → **develop**: 공개 미리보기만 갱신한다. 정식판을 다시 배포할 때만 **main**을 고른다. 과거 버전을 복구하려면 아래 절차를 사용한다.
- 정식 자동 배포가 켜져 있으면 `main`의 앱 변경은 같은 워크플로가 처리한다. 각 실행이 선택한 채널·커밋·검사 및 배포 결과는 Actions 로그에서 확인한다. 동시 발행은 한 건으로 제한하고, 더 최신인 런타임 변경이 있으면 이전 정식 후보를 승격하지 않는다. 뒤이어 문서만 병합된 경우에는 검증을 마친 런타임 후보를 계속 배포한다.
- GitHub 환경 `public-develop-preview`는 develop만, `production-workers`는 main만 허용한다. 각 환경에는 `CLOUDFLARE_ACCOUNT_ID` 변수와, 해당 Worker만 편집할 수 있는 만료일 있는 `CLOUDFLARE_WORKER_TOKEN` 시크릿을 넣는다. 같은 Worker의 미리보기 토큰도 정식판을 수정할 권한이 있으므로, 환경 제한을 Cloudflare의 미리보기 전용 권한으로 혼동하지 않는다.
- 환경 제한과 토큰을 검증한 뒤에만 저장소 변수 `PUBLIC_DEVELOP_PREVIEW_ENABLED`, `PRODUCTION_DEPLOY_ENABLED`를 채널별로 켠다. 꺼져 있으면 실제 배포는 건너뛴다. 배포를 멈출 때는 해당 변수를 끄고, 이미 진행 중인 실행의 결과를 확인한다.
- 동일한 홈페이지 전용 토큰을 두 환경에 넣을 수 있다. 값은 채팅이나 로그로 전달하지 않는다. 환경별 등록은 `gh secret set CLOUDFLARE_WORKER_TOKEN -R yimsemin/subproject -e public-develop-preview`와 `gh secret set CLOUDFLARE_WORKER_TOKEN -R yimsemin/subproject -e production-workers`의 대화형 입력을 사용한다. 교체 순서와 만료 영향은 [공통 정책](../../../docs/cloudflare-cutover.md#배포-정책-적용과-인계)을 따른다.

## 로컬 Workers 확인

저장소 루트에서 Workers 산출물을 `dist-worker/`에 빌드하고 로컬 서버를 시작한다. Wrangler는 [공용 배포 도구](../../../.github/actions/static-worker-release/action.yml)의 `WRANGLER_VERSION`과 같은 버전을 쓴다.

```sh
npm run build:workers
npm exec --yes --package wrangler@4.171.0 -- wrangler dev --local --ip 127.0.0.1 --port 8787
```

다른 터미널에서 `node scripts/check-workers-preview.mjs http://127.0.0.1:8787`을 실행한다. 운영 응답을 확인할 때는 운영 배포와 같은 커밋의 Workers 빌드를 사용하고 검사 주소를 `https://subproject.kr/`로 지정한다. 운영 `robots.txt`는 Cloudflare의 관리 규칙을 제외한 사이트 규칙을 비교한다.

## 실패 및 복구

- 정식판은 업로드하기 전에 홈의 같은 사이트 프로젝트 링크가 모두 리디렉션 없이 열리는지 확인한다. 하나라도 실패하면 배포를 멈추므로, 해당 앱을 먼저 배포한 뒤 다시 실행한다.
- 정식판은 업로드한 버전의 주소에서 한·영 홈페이지와 대표 정적 파일을 검증한 뒤 같은 버전을 승격한다. 운영 확인에 실패하면 그 버전이 아직 운영 중일 때만 같은 Worker의 직전 버전을 복원한다. 후보·직전 버전 번호는 실행 로그, 현재 활성 버전은 Cloudflare Deployments 또는 Wrangler에서 확인한다.
- 되돌리기 전에는 먼저 정식 자동 배포를 잠그고, 진행 중이거나 대기 중인 실행을 확인한다. 현재 배포의 문제인지 확인되면 같은 Worker의 정상 버전만 활성화한다. 도메인·DNS·라우터·바인딩은 함께 변경하지 않는다.
