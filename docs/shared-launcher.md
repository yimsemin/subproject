# 공용 도구 런처

런처는 `/tools/` 아래의 공개 작업 화면에만 연결합니다. 대상은 Wakeup(`/tools/wakeup/`), Simple Light(`/tools/simple-light/`), VideoReady(`/tools/videoready/`), TrackTXT(`/tools/tracktxt/`)입니다. subproject.kr 홈, 도구 목록 자체, 독립 제품 경로, 기존 서브도메인, 관리자·로그인·민감한 화면에는 추가하지 않습니다.

## 도구에 연결

도구 HTML의 `<head>`에 스타일과 모듈, `<body>`의 직계 자식으로 위치 요소를 추가합니다. 앱의 기존 CSP가 자바스크립트, 스타일시트, 요청에 해당 사이트의 `'self'`를 허용하는지 확인합니다. 인라인 스크립트·스타일, 외부 출처, 쿠키 또는 CSP 예외는 필요하지 않습니다.

```html
<link rel="stylesheet" href="/_shared/launcher/v1.css">
<script type="module" src="/_shared/launcher/v1.js"></script>

<div data-subproject-launcher="wakeup" data-subproject-tool-name="Wakeup"></div>
```

화면 오른쪽 아래 44px 버튼을 누르면 현재 도구명(링크 아님), 홈, 모든 도구, 필요할 때만 관련 도구가 나타납니다. 버튼 바깥 클릭과 Esc는 브라우저 기본 동작이며 도구의 전역 키를 가로채지 않습니다. 주소에서는 영어 여부만 전달하고 기존 쿼리나 해시는 보내지 않습니다. 목록을 못 불러와도 홈과 모든 도구는 쓸 수 있습니다. Popover API를 지원하지 않는 브라우저에서는 버튼이 도구 목록으로 바로 이동합니다.

시안에서 버튼이 기존 조작 요소를 가리면 먼저 좌표와 뷰포트를 재검토합니다. 필요한 경우 앱 CSS에서 `.sp-launcher`의 `--sp-launcher-offset`을 조정합니다. Android/iOS 및 키보드 환경에서 첫 탭 순서, 열기·닫기, 화면 확대, 아래쪽 조작과의 충돌을 확인한 뒤 활성화합니다.

## 등록·배포

- `src/data/projects.json`: 표시 이름과 현재 유효한 공개 프로젝트의 정본입니다.
- `src/data/launcher.json`: 도구 ID, 확정된 동일 출처 경로, 영어 경로 지원 여부, 관련 도구 ID를 명시합니다. 현재 도구를 제외해 최대 세 개를 수동으로 순서 지정합니다. 지금은 작업 성격이 가까운 도구를 먼저 둡니다. 화면 관련 도구인 Wakeup과 Simple Light, 미디어 관련 도구인 VideoReady와 TrackTXT를 먼저 서로 연결합니다. 관련 항목이 없으면 빈 목록을 두며, 전체 목록을 자동 추천하지 않습니다. 한국어만 지원하는 TrackTXT에는 영어 쿼리를 붙이지 않습니다.
- `tools-v1.json`: 빌드가 이름, 경로와 연결에 필요한 최소 정보만 생성합니다. 등록되지 않았거나 비공개 표시(`listed: false`)인 프로젝트는 포함하지 않습니다. 프로젝트의 저장소 주소나 내부 정보는 이 파일에 내보내지 않습니다.

변경이 기존 도구와 호환되지 않으면 새 JS·CSS·데이터 버전을 발행하고 도구 단위로 바꿉니다. 기존 URL은 구버전 도구에 필요하므로 즉시 제거하지 않습니다. 공유 파일은 홈의 정적 자산에 배포합니다. 도구 앱의 Worker가 `/_shared/launcher/`를 가로채는 광범위한 Route에 묶이지 않도록 합니다.

`npm run check`로 빌드와 동작 계약을 검증합니다. 버전 프리뷰에서 `node scripts/check-workers-preview.mjs <URL>`로 JS·CSS·데이터의 서버 응답을 확인합니다. 템플릿 자체에는 런처를 넣지 않았으므로 실제 도구 화면 검증은 해당 도구가 연결된 후에 진행합니다.
