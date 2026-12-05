# Develop 미리보기 공용 주소

사용자가 보는 주소는 `https://develop.subproject.workers.dev/<정식판과 같은 경로>`다. `develop` Worker 하나가 명시적으로 등록된 개별 Worker의 이름 있는 `develop` Preview로 요청을 보낸다. 이 Worker는 운영 도메인, DNS, 운영 리소스 및 서비스 바인딩을 갖지 않는다. 등록되지 않은 경로는 운영판으로 넘기지 않고 404로 응답한다.

- 운영판 배포와 개별 Preview 갱신은 각 서비스가 소유한다. 개별 Preview가 갱신될 때 중계 Worker는 재배포할 필요가 없다.
- 공용 주소의 경로 목록은 `worker.mjs`가 소유한다. 새 연결은 검증된 Preview만 추가한다. Cloudflare 서비스 바인딩은 대상 Worker의 운영 배포를 호출하므로 Preview 연결에 사용하지 않는다.
- 서로 다른 도구가 이 호스트를 하나의 브라우저 출처로 공유한다. 로그인이나 실제 데이터가 필요한 미리보기를 추가하기 전에 전체 호스트 접근 정책과 테스트 데이터 격리를 검증한다. 공개 경로에서 사용자 쿠키나 인증 값을 전달하지 않는다.
- 진입 경로는 검색 색인을 허용하지 않는다. `noindex`는 인증이나 접근 통제가 아니다.

## 검증 및 배포

1. `node --test deploy/preview-gateway/worker.test.mjs`로 미등록 경로, 경로 보존, 자격 증명 미전달, 오류 처리와 같은 주소 내 이동을 확인한다.
2. 대상을 새로 연결할 때 개별 Preview에서 새 경로와 정적 리소스가 응답하고 운영 배포와 분리되는지 확인한다.
3. Cloudflare 계정이 맞는지 확인하고, 저장소 루트에서 Wrangler `4.170.0` 이상으로 `wrangler deploy --config deploy/preview-gateway/wrangler.json`을 실행한다. 이 설정은 `develop` Worker만 대상으로 한다.
4. 통합 주소에서 주소창에 표시되는 호스트, 앱의 주요 동작 및 정식판 복귀 링크를 테스트한다. 문제 발생 시 `develop` Worker의 이전 버전만 복원한다.
