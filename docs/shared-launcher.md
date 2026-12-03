# 공용 홈 메뉴

Wakeup, Simple Light, VideoReady, TrackTXT의 `/tools/<slug>/` 공개 작업 화면에만 적용합니다. 홈, 독립 제품, 이전 서브도메인과 관리자 화면에는 넣지 않습니다.

```html
<link rel="stylesheet" href="/_shared/launcher/v2.css">
<script type="module" src="/_shared/launcher/v2.js"></script>
<div data-subproject-launcher="wakeup"></div>
```

우측 하단 44px 청록색 집 아이콘을 누르면 팝업 없이 subProject 홈으로 이동합니다. 앱의 `?lang=en`만 홈에 전달하고, 다른 쿼리와 해시는 보내지 않습니다. 목록 요청, 로고 이미지 및 별도 메뉴 스타일은 사용하지 않습니다.

고정 위치는 앱마다 바꾸지 않습니다. 조작 요소가 겹치면 앱에서 해당 요소의 여유 공간을 확보합니다. 키보드 Enter, 좁은 화면과 확대 화면, 스크롤과 하단 조작을 확인합니다. 기존 배포의 v1 자산은 롤백과 열린 탭을 위해 유지합니다.

`/tools`와 `/tools/`는 도구 목록 대신 홈으로 연결합니다. 개별 경로는 그대로 유지합니다.
