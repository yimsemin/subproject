# Develop 미리보기 공용 주소

사용자가 보는 주소는 `https://develop.subproject.workers.dev/<정식판과 같은 경로>`다. `develop` Worker 하나가 명시적으로 등록된 개별 Worker의 이름 있는 `develop` Preview로 요청을 보낸다. 이 Worker는 운영 도메인, DNS, 운영 리소스 및 서비스 바인딩을 갖지 않는다. 통합 도구의 `/tools/<slug>/`는 통합 Worker의 develop 미리보기로 보낸다. 다른 Worker를 쓰는 TrackTXT와 독립 제품의 정확한 경로가 우선한다. 미배포 경로는 404이며 운영판으로 넘기지 않는다. 루트는 홈페이지의 develop 빌드를 표시하며, 등록된 앱 링크만 같은 미리보기 호스트를 유지한다.

- 운영판 배포와 개별 Preview 갱신은 각 서비스가 소유한다. 개별 Preview가 갱신될 때 중계 Worker는 재배포할 필요가 없다.
- 통합 도구를 추가할 때 게이트웨이 수정이나 배포는 필요 없다. [Tools checks](https://github.com/yimsemin/subproject-tools/actions/workflows/tools-check.yml)를 develop에서 수동 실행하고 공용 주소를 확인한다. 별도 Worker를 새로 연결할 때만 검증된 Preview를 `worker.mjs`의 예외 경로에 추가한다.
- 서로 다른 도구가 이 호스트를 하나의 브라우저 출처로 공유한다. 로그인이나 실제 데이터가 필요한 미리보기를 추가하기 전에 전체 호스트 접근 정책과 테스트 데이터 격리를 검증한다. 공개 경로에서 사용자 쿠키나 인증 값을 전달하지 않는다. GET·HEAD 외에는 TrackTXT의 정확한 resolve 경로에서만 같은 출처의 제한된 JSON POST를 허용한다. TrackTXT의 Preview는 별도 캐시와 외부 호출 제한을 쓰며 Cloudflare 계정 전체 쿼터는 공유된다.
- 진입 경로는 검색 색인을 허용하지 않는다. `noindex`는 인증이나 접근 통제가 아니다.

## 공개 기준과 링크 표기

공개 미리보기 주소는 정식판과 같은 경로를 쓰는 공용 주소 하나만 안내한다. 개별 Worker의 미리보기 주소와 배포 ID는 운영 확인용이다. 저장소 README에는 **정식 배포**와 **개발 미리보기**를 표기하되, 외부에서 기능을 검증한 뒤에만 미리보기 링크를 추가한다. 서비스 화면에는 명시적으로 지정한 서비스만 미리보기 링크를 표시하고, 미리보기 화면에는 가능하면 해당 정식판으로 돌아가는 링크를 둔다. 현재 정식판 화면에서 미리보기로 이동할 수 있는 서비스는 PPTX, BlockPlan, Uthabiti다. 아직 갱신이 수동이면 최신 develop이 자동 반영된다고 적지 않는다.

공개판에는 운영 데이터, 운영 저장소에 대한 쓰기 권한, 내부 전용 기능 및 공개 불가 파일을 포함하지 않는다. 외부 API가 필요한 도구는 테스트용 설정과 호출 제한을 확인하고, 페이지 로딩뿐 아니라 실제 사용 흐름을 시험한다. 미리보기는 운영과 다른 브라우저 출처이지만 미리보기 도구끼리는 한 출처를 공유하므로 테스트 자료만 사용한다. 공용 주소와 직접 미리보기 주소 양쪽에 같은 공개 안전 기준을 적용한다.

## 검증 및 배포

1. `node --test deploy/preview-gateway/worker.test.mjs`로 미등록 경로, 경로 보존, 자격 증명 미전달, 오류 처리와 같은 주소 내 이동을 확인한다.
2. 대상을 새로 연결할 때 개별 Preview에서 새 경로와 정적 리소스가 응답하고 운영 배포와 분리되는지 확인한다.
3. 게이트웨이 자체를 변경한 경우에만 [Deploy shared preview gateway](https://github.com/yimsemin/subproject/actions/workflows/deploy-preview-gateway.yml)를 develop에서 실행한다. 기존 공개 미리보기 환경을 사용하며, `develop` Worker만 갱신하고 확인이 실패하면 직전 버전으로 되돌린다.
4. 통합 주소에서 주소창에 표시되는 호스트, 앱의 주요 동작 및 정식판 복귀 링크를 테스트한다. 문제 발생 시 `develop` Worker의 이전 버전만 복원한다.


## 개별 미리보기 갱신

정식판·개발판의 실행 조건은 [공통 배포 정책](../../docs/cloudflare-cutover.md#배포와-복구), 홈페이지의 실행 방법은 [홈페이지 배포 안내](automation/README.md)를 따릅니다. 개별 앱의 미리보기 버전 갱신만으로는 공용 주소 Worker를 재배포하지 않습니다.
