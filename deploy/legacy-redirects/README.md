# 기존 도메인 리디렉션 운영

예전 서브도메인 여덟 개를 전용 Worker `subproject-legacy-redirects`가 새 주소로 연결합니다. 호스트마다 프록시된 A 레코드와 정확한 Worker 라우트를 Cloudflare에서만 관리하며, 이 Wrangler 설정에는 Route, Custom Domain, workers.dev 및 버전 프리뷰를 넣지 않습니다. 운영 애플리케이션 Worker를 재배포하지 않습니다.

| 구분 | 기존 주소에서 제공하는 동작 |
| --- | --- |
| TrackTXT 기존 API와 안내 문서 | 2026년 12월 5일 종료. 구 API와 안내 문서는 새 API를 안내하는 410을 반환하며 전달·리디렉션하지 않습니다. [현재 OpenAPI](https://subproject.kr/tools/tracktxt/openapi.json)를 사용합니다. |
| 기존 공개 화면 | 2027-01-01 00:00 KST 전까지 알려진 GET·HEAD 경로만 쿼리를 보존하는 307입니다. 프래그먼트는 브라우저가 전달합니다. |
| 기존 공개 화면 종료 후 | 라우트 제거 전에는 해당 경로가 410을 반환합니다. 범위 밖 호스트와 경로는 404입니다. |

`worker.mjs`의 여덟 호스트는 확인된 범위입니다. Apex, 다른 서브도메인 및 `.pages.dev` 주소는 포함하지 않습니다. BlockPlan은 `/topdesign` 변형만, EstiPDF는 공개 가이드만 별도 경로로 연결합니다. 관리자 페이지, Uthabiti의 기존 Enka 경로, 플랫폼 설정 파일은 연결하지 않습니다. `pptx-public-paths.mjs`는 공개 _최종.pptx 배포본의 정확한 파일 목록입니다. 파일을 복사해 제공하지 않고 게시 확인된 동일 경로에만 연결합니다. 사용자가 내려받은 결과 파일은 브라우저에서 생성되며 이 목록과 무관합니다.

`tracktxt-public/`에는 기존 공개 OpenAPI, llms.txt, robots.txt(앱 설정분), sitemap.xml과 원래 MIT 고지를 보존했습니다. 사용자 데이터, 비공개 저장소 주소, 인증 정보는 없습니다.

## 확인과 종료

- 코드를 바꾸면 저장소 루트에서 `node --test deploy/legacy-redirects/worker.test.mjs`를 실행합니다. 호스트·경로 경계, 시작 및 종료 시각, 쿼리 보존, API 메서드/응답, 안내 문서, 차단 경로를 확인합니다. 실제 계정 자료는 넣지 않습니다.
- 문제가 생기면 해당 호스트의 연결만 되돌립니다. 새 주소를 제공하는 Worker는 변경하지 않습니다.
- 기존 서브도메인의 브라우저 저장 데이터는 새 주소로 이동하지 않습니다.
- 종료 뒤 정리할 일은 [로드맵](../../docs/roadmap.md#기존-서브도메인)에 있습니다.
