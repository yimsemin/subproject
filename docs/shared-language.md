# 언어 주소와 화면 문구

`subproject.kr` 아래에 배포하는 앱과 도구의 언어 기준입니다. 주소, 저장, 언어 화면 생성은 이 저장소의 공용 코드가 맡고, 앱 저장소에는 번역 문구와 연결 설정만 둡니다. `/tools/<slug>/` 도구의 주소도 규칙이 같습니다. `subproject-tools`의 도구는 통합 빌드가 아래 과정을 대신합니다.

## 주소와 언어 결정

| 주소 | 화면 |
| --- | --- |
| `/<slug>/`, `/<slug>/ko/` | 한국어. 대표 주소는 `/<slug>/` |
| `/<slug>/en/` | 영어 |

- **결정 순서**: 예전 `?lang=` 링크, 주소의 언어 폴더, 저장된 `subproject.lang`, 한국어 순입니다. 저장된 언어가 영어면 `/<slug>/`에서 `/<slug>/en/`으로 옮깁니다.
- **전환**: 페이지를 다시 열지 않고 문구와 주소만 바꿉니다. 입력, 선택한 파일, 진행 중인 작업, 다른 쿼리와 해시는 유지합니다. 메타 태그는 다음에 열 때 바뀝니다. 화면에 있던 상대 링크와 아이콘은 원래 대상을 계속 가리킵니다.
- **저장**: 같은 출처의 홈페이지와 앱이 브라우저의 `subproject.lang`을 함께 씁니다. 주소에 언어가 있으면 그 언어를 저장합니다. 앱이 저장된 언어를 지원하지 않으면 한국어로 보여 주고 저장값은 바꾸지 않습니다. 저장이 차단된 브라우저에서는 주소의 언어를 따릅니다.
- **`?lang=`**: 예전 링크를 언어 주소로 옮길 때만 읽습니다. 새 링크에는 쓰지 않습니다. 값이 둘 이상이거나 지원하지 않는 언어면 무시합니다.
- **홈페이지**: 언어마다 화면이 따로 있어 `<a data-sp-language-link="en">` 링크로 옮깁니다. 공용 코드가 링크에 쿼리와 해시를 붙이고 선택을 저장합니다. `/?lang=en`은 `/en/`으로 옮기고, `/?lang=ko`는 한국어를 저장한 뒤 `/`로 정리합니다.
- 앱은 주소의 언어나 저장된 언어를 직접 읽고 쓰지 않습니다. 현재 언어는 `<html lang>`입니다.

## 앱에 연결하기

### 1. 공용 코드 설치

[릴리스](https://github.com/yimsemin/subproject/releases)한 버전의 태그를 지정합니다. 갱신할 때는 [변경 이력](../CHANGELOG.md)에서 앱에서 할 일을 확인하고 같은 명령에 새 태그를 적습니다. `vX.Y.Z`를 최신 태그로 바꿔 실행합니다.

```sh
npm install -D https://codeload.github.com/yimsemin/subproject/tar.gz/vX.Y.Z
```

### 2. 빌드 마지막에 언어 화면 만들기

앱의 빌드가 한국어 `dist/index.html`을 만든 다음 한 번 호출합니다. CommonJS에서는 `await import("subproject/language")`로 불러옵니다.

```js
import { localizePages } from "subproject/language";
import ko from "../src/i18n/ko.js";
import en from "../src/i18n/en.js";

localizePages({
  dist: "dist",
  url: "https://subproject.kr/<slug>/",
  messages: { ko, en },
  pages: { en: { title: en.pageTitle, description: "…" } },
});
```

- `ko/index.html`, `en/index.html`과 공용 파일을 담은 `subproject/` 폴더가 생기고 세 화면에 `canonical`과 `hreflang`이 들어갑니다. 한국어만 제공하는 앱은 `pages`를 생략하며 `hreflang` 없이 `ko/`만 생깁니다. HTML의 상대 파일 주소는 언어 화면에 맞게 바뀝니다.
- `pages.en`에는 검색·공유 문구를 적습니다. 탭 제목은 HTML의 `<title data-i18n="pageTitle">`과 같은 문구를 써서 언어를 바꿀 때 함께 바뀌게 합니다. `image`와 `imageAlt`에는 영어 공유 이미지를, `socialDescription`과 `manifest`는 필요할 때만 적습니다.
- 화면 테마를 제공하는 앱은 `theme: true`를 적습니다. [화면 테마](shared-theme.md#앱에-연결하기)
- 앱이 언어를 따로 저장해 왔다면 `legacyKey`에 그 키를 적습니다. 공용 저장값이 없을 때만 기존 선택을 이어받습니다.
- 한국어와 영어의 키가 다르거나, 영어 화면에 한국어가 남으면 빌드가 실패합니다. 번역하지 않는 언어 이름에는 `lang="ko"`를 붙입니다.

### 3. 언어 선택 두기

헤더 오른쪽의 `.sp-tool-preferences` 안에 `<select data-sp-tool-language>`를 둡니다. [설정 버튼 구조](shared-theme.md#앱에-연결하기)에서 테마가 없는 앱은 테마 선택만 뺍니다. 값이 바뀌면 공용 코드가 저장과 주소를 처리합니다.

### 4. 화면 문구 바꾸기

```js
const language = globalThis.subProjectLanguage;
language?.onChange((lang) => {
  language.translate({ ko, en }[lang]); // data-i18n으로 표시한 문구
  renderMessages(); // 코드가 만든 문구는 앱이 다시 그린다
});
```

공용 코드는 빌드 결과에만 연결됩니다. 소스를 바로 여는 개발 서버에서는 `subProjectLanguage`가 없으므로 한국어로 동작해야 합니다. 공용 스타일도 없으므로 헤더 배치는 빌드 결과로 확인합니다.

### 5. 배포 설정

`scripts/release.config.mjs`에 `languages: ["ko", "en"]`을 추가합니다. [공용 배포 도구](cloudflare-cutover.md#공용-배포-도구)가 언어 화면, 주소, 파일 연결을 검사하고 어긋나면 배포를 멈춥니다. 예전 링크 확인용 `queries: ["?lang=en"]`은 그대로 둘 수 있습니다.

배포를 확인한 뒤 이 저장소의 [프로젝트 목록](../src/data/projects.json)에 `"linkLanguages": ["en"]`을 등록합니다.

## 문구 파일

- 문구는 `src/i18n/ko.js`와 `src/i18n/en.js`에 `export default { 키: "문구" }`로 둡니다. 키는 두 파일이 같아야 하고, `states.saving`처럼 묶을 수 있습니다. 번들 없이 일반 스크립트로 동작하는 앱은 같은 경로와 키를 유지하고, 브라우저 전역과 CommonJS에서 함께 읽는 형식을 쓸 수 있습니다.
- HTML의 고정 문구에는 아래 표식을 붙입니다. `data-i18n`을 붙인 요소에는 글자만 두고, 링크 등이 섞인 문장은 `span`으로 나눕니다.
- 코드가 만드는 문구는 `t("키", { count: 3 })`로 읽고, 문구 안의 값은 `{count}`로 적습니다. 문구를 조각으로 이어 붙이지 않습니다.
- 동작은 표시 문구가 아니라 상태 코드로 나눕니다. 화면에 보이는 오류도 코드로 구분해 문구 파일에서 찾습니다.
- 작업자(Worker)는 문구 대신 코드와 값을 보내고 화면이 문구를 만듭니다.

| 속성 | 바꾸는 것 |
| --- | --- |
| `data-i18n` | 요소의 글자 |
| `data-i18n-label` | `aria-label`(`optgroup`은 `label`) |
| `data-i18n-placeholder`, `-content`, `-alt`, `-title` | 같은 이름의 속성 |

이미 i18next처럼 복수형·용어 관리를 갖춘 카탈로그를 쓰는 앱은 그 카탈로그를 유지합니다. `messages`를 생략하고 `onChange`에서 카탈로그의 언어를 바꿉니다. 새 앱은 위 문구 파일을 씁니다.

## 확인할 것

- `/`, `/ko/`, `/en/`을 직접 열기, 새로고침, 예전 `?lang=en` 링크
- 입력과 결과가 있는 상태에서 언어 전환: 작업 유지, 쿼리·해시 보존, 진행·완료·오류 문구까지 번역
- 언어 화면에서 스크립트·작업자·글꼴·변환 엔진·API의 주소. 스크립트에서는 `new URL("./file", import.meta.url)` 또는 `document.currentScript.src` 기준으로 만듭니다. 언어를 바꾸면 문서 주소의 폴더가 달라지므로 문서 기준 상대 주소는 쓰지 않습니다.
- 저장소가 차단된 브라우저, 360px 폭, 키보드 조작

## 기준을 바꿀 때

공용 코드는 [`shared/language/`](../shared/language/build.mjs)에 있습니다. `npm run check`로 검사하고 [버전 규칙](../AGENTS.md#브랜치-운영)에 따라 릴리스한 뒤, 이 기준을 쓰는 앱을 새 버전으로 갱신해 확인합니다. 배포 도구의 검사는 `main` 병합 직후 모든 앱에 적용되므로 먼저 각 앱의 빌드로 확인합니다.

새 언어를 추가할 때는 [공용 언어 코드](../shared/language/language.js)와 [홈페이지 콘텐츠](../scripts/content.mjs)의 언어 목록에 등록하고, 홈페이지 번역과 프로젝트별 소개 문구를 준비합니다. 앱은 실제 번역을 제공할 때만 언어 선택지에 추가합니다.
