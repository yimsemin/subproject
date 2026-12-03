# 공용 홈 메뉴

Wakeup, Simple Light, VideoReady, TrackTXT의 `/tools/<slug>/` 공개 작업 화면에만 적용합니다. 홈, 독립 제품, 이전 서브도메인과 관리자 화면에는 넣지 않습니다.

```html
<link rel="stylesheet" href="/_shared/launcher/v2.css">
<script type="module" src="/_shared/launcher/v2.js"></script>
<div data-subproject-launcher="wakeup"></div>
```

우측 하단 44px 버튼을 누르면 subProject 로고 링크 하나가 열립니다. 기존 사이트 로고를 사용하고, `?lang=en`만 홈에 전달합니다. 바깥 클릭과 Esc는 네이티브 팝오버로 처리하며, 팝오버를 지원하지 않으면 버튼은 홈 링크로 동작합니다. 목록 요청과 별도 데이터 파일은 사용하지 않습니다.

고정 위치는 앱마다 바꾸지 않습니다. 겹칠 때는 좁은 화면의 조작 영역에 아래 여백을 확보합니다. 앱에 연결한 뒤 키보드 탭·Esc, 좁은 화면과 확대 화면, 하단 조작과의 충돌을 확인합니다. 기존 배포의 v1 자산은 롤백 및 열린 탭을 위해 유지합니다.

`/tools`와 `/tools/`는 도구 목록 대신 홈으로 연결합니다. 개별 경로는 그대로 유지합니다.
