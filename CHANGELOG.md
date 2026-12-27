# Changelog

앱과 도구가 함께 쓰는 공용 요소의 변경을 기록합니다.

## [Unreleased]

## 0.5.3

### Changed
- **테마 버튼.** 모든 화면 폭에서 테마가 버튼 하나와 메뉴로 보입니다. 설정 묶음의 폭은 96px입니다. 테스트에서 `.language-button`으로 언어 버튼을 찾던 앱은 `[data-sp-tool-language] + sp-preference .picker-button`을 씁니다.

## 0.5.2

### Changed
- **좁은 화면의 테마 버튼.** 폭 480px 이하에서는 테마 버튼 3개가 버튼 하나와 메뉴로 바뀝니다. 설정 묶음이 172px에서 96px로 줄어 앱 이름과 한 줄에 놓기 쉽습니다. 앱에서 할 일은 없습니다.

## 0.5.1

### Fixed
- **테마·언어 버튼.** 앱의 `button` 스타일이 섞여 테마 버튼이 언어 버튼보다 높아지던 문제를 고쳤습니다. 버튼을 Shadow DOM에 넣어 두 버튼 모두 44px입니다. 앱에서 할 일은 없습니다. `.sp-pref-*` 선택자로 모양을 바꾼 앱은 `--sp-pref-*` 색 변수를 씁니다.

## 0.5.0

### Added
- **언어 주소와 화면 문구.** 모든 앱에서 `/ko/`, `/en/` 화면을 만들고 언어 선택을 저장합니다. 새로고침 없이 언어를 바꿔도 작업 내용과 링크, 아이콘이 유지됩니다. 한국어만 제공하는 앱도 `localizePages`와 `languages: ["ko"]`를 씁니다. [언어 주소와 화면 문구](https://github.com/yimsemin/subproject/blob/main/docs/shared-language.md)
- **화면 테마와 설정 버튼.** `localizePages`에 `theme: true`를 적으면 테마 저장, 다른 탭과의 동기화, 테마·언어 아이콘 버튼을 공용 코드가 맡습니다. 앱이 직접 구현한 테마 코드는 지우고, 전에 쓰던 저장 키는 `legacyThemeKey`에 적습니다. [화면 테마](https://github.com/yimsemin/subproject/blob/main/docs/shared-theme.md)
- **공용 배포 도구.** 앱마다 설정 파일만 두면 패키지 검사, 미리보기 게시, 정식 전환, 실패 시 복구를 처리합니다. 배포 설정에 `languages`를 적습니다.
- **보안 헤더.** 모든 앱과 도구에 같은 헤더를 넣습니다. 앱의 `_headers` 파일을 지우고 필요한 예외만 `security`에 적습니다.
- **검색과 공유 검사.** 제목, 설명, 공유 이미지, 아이콘을 검사합니다. 빠진 항목이 있으면 배포가 멈춥니다. 공유 이미지는 `subproject/share-image`로 만듭니다.
- **공용 파일 대조.** 앱에 복사된 공용 파일이 설치한 버전과 다르면 배포가 멈춥니다. 직접 확인하려면 `subproject/files`의 `checkSharedFiles`를 씁니다.
- **공용 코드 버전 확인.** 최신 버전이 아니면 개발 미리보기를 멈추고 정식 배포에는 경고를 남깁니다.
- **공용 홈 버튼.** `/tools/` 도구에서 쓰던 언어의 홈으로 돌아갑니다.
