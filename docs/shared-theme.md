# subProject 화면 테마

- 선택지는 **시스템 · 라이트 · 다크**입니다. 같은 브라우저에서 같은 출처의 홈페이지와 지원 도구가 브라우저 저장소 `localStorage`의 `subproject.theme` 설정을 함께 사용합니다. 허용 값은 `system`, `light`, `dark`입니다. 정식판과 개발 미리보기, 다른 기기·브라우저 사이에는 설정을 보내지 않습니다.
- 값이 없거나 잘못되면 시스템 설정을 따릅니다. 기존 앱이 화면 테마를 따로 기억했다면, 공용 값이 없을 때만 기존 선택을 유지할 수 있습니다. 공용 값은 사용자가 테마를 고를 때만 기록합니다. 저장할 수 없어도 현재 화면은 바꿀 수 있어야 합니다.
- 앱은 처음 열 때와 다른 탭에서 `storage` 이벤트가 왔을 때 공용 값을 읽습니다. **시스템**일 때는 운영체제의 밝기 변경도 따릅니다. 색상과 명암은 앱마다 관리합니다. 조명 색과 같이 도구가 만드는 결과물이나 명시적인 프리셋까지 바꾸지 않습니다.
- 테마 제공은 선택입니다. 제공하는 앱은 아래 공용 코드를 쓰고 저장과 적용을 직접 구현하지 않습니다.

## 앱에 연결하기

[`localizePages`](shared-language.md#2-빌드-마지막에-언어-화면-만들기)에 `theme: true`를 적습니다. 전에 앱이 테마를 따로 저장했다면 `legacyThemeKey`에 그 키를 적어 기존 선택을 이어받습니다. 공용 코드는 화면을 그리기 전에 `<html data-theme="light|dark">`를 정하므로 CSS는 이 값만 보면 됩니다.

테마와 언어 선택은 헤더 오른쪽에 테마, 언어 순서로 둡니다. 아래 구조를 쓰면 공용 코드가 아이콘 버튼으로 바꿔 보여 주고, 스크립트가 실패하면 선택 상자가 그대로 보입니다.

```html
<header class="sp-tool-header">
  <h1>앱 이름</h1>
  <div class="sp-tool-preferences">
    <select data-sp-tool-theme aria-label="화면 테마" data-i18n-label="themeLabel">
      <option value="system" data-i18n="themeSystem">시스템</option>
      <option value="light" data-i18n="themeLight">라이트</option>
      <option value="dark" data-i18n="themeDark">다크</option>
    </select>
    <select data-sp-tool-language aria-label="언어 선택" data-i18n-label="languageLabel">
      <option value="ko" lang="ko">한국어</option>
      <option value="en" lang="en">English</option>
    </select>
  </div>
</header>
```

- 테마는 버튼 3개로 보이고, 폭 480px 이하에서는 현재 테마 아이콘 버튼 하나와 메뉴로 바뀝니다. 언어는 항상 버튼 하나와 메뉴입니다.
- 아이콘 버튼은 `<sp-preference>`의 Shadow DOM에 있어 앱의 `button` 같은 CSS 규칙이 적용되지 않습니다. 높이는 44px이며, 색만 `--sp-pref-fg`, `--sp-pref-border`, `--sp-pref-bg`, `--sp-pref-accent`로 앱에 맞춥니다.
- 캔버스처럼 CSS로 다시 그려지지 않는 화면은 `globalThis.subProjectTheme?.onChange((theme) => …)`에서 다시 그립니다. 현재 밝기는 `current()`로 읽습니다.
- 공용 코드는 빌드 결과에만 연결됩니다. 소스를 바로 여는 개발 서버에서는 `subProjectTheme`이 없으므로 라이트로 동작해야 합니다.
