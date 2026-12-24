# 앱 공통 기준

`subproject.kr` 아래에 배포하는 모든 앱이 따르는 기준입니다. 공용 코드는 이 저장소에만 두고, 각 앱 저장소에는 번역 문구, 연결 설정, 예외와 고유 규칙만 둡니다. `/tools/` 아래 도구는 이 기준과 함께 [도구 공통 기준](https://github.com/yimsemin/subproject-tools/blob/main/docs/tool-standard.md)도 따릅니다.

| 항목 | 공용 코드 | 앱에 두는 것 |
| --- | --- | --- |
| [언어 주소와 화면 문구](shared-language.md) | `subproject/language` | 번역 문구, 문구를 다시 그리는 코드 |
| [화면 테마](shared-theme.md)와 설정 버튼 | `subproject/language`가 함께 연결 | 색상, 테마 제공 여부 |
| [보안 헤더](#보안-헤더) | `subproject/headers` | 꼭 필요한 예외 |
| [검색과 공유](#검색과-공유) | `subproject/page` | 제목, 설명, 공유 이미지 |
| [공유 이미지](#공유-이미지) | `subproject/share-image` | 이름, 제목, 그림 |
| [배포](cloudflare-cutover.md#공용-배포-도구)와 [공용 파일 대조](#공용-파일-대조) | `static-worker-release` 액션, `subproject/files` | `scripts/release.config.mjs` |

## 버전

앱은 [릴리스](https://github.com/yimsemin/subproject/releases) 태그로 공용 코드를 설치하고, 항상 최신 버전을 씁니다. 공용 배포 도구가 설치된 버전을 확인합니다. 최신이 아니면 개발 미리보기는 멈추고, 정식 배포는 경고만 남깁니다. 급한 수정은 갱신 전에도 배포할 수 있습니다.

갱신할 때는 [변경 이력](../CHANGELOG.md)에서 앱에서 할 일을 확인하고 [설치 명령](shared-language.md#1-공용-코드-설치)에 새 태그를 적습니다.

## 공용 파일 대조

빌드가 앱에 복사한 `subproject/` 파일은 설치한 공용 코드와 내용이 같아야 합니다. 배포 도구와 도구 모음의 검사가 파일을 하나씩 비교하고, 빠지거나 달라지면 멈춥니다. 복사할 파일의 목록은 [`shared/files.mjs`](../shared/files.mjs) 한 곳에 있습니다.

### 여러 저장소를 한 번에 확인하기

공용 코드나 이 기준을 바꾼 뒤에는 앱 저장소를 이 저장소와 같은 폴더에 받아 각각 설치하고 빌드한 다음 아래 명령을 실행합니다.

```sh
npm run check:apps
```

저장소마다 공용 코드 버전, 공용 파일의 내용, 직접 둔 `_headers`·`robots.txt`·`sitemap.xml`, 작업 지침의 기준 링크, 배포 패키지를 확인합니다. 프로젝트 목록에 공개 주소가 있는 앱을 확인하지 못하면 검사가 실패합니다.

## 보안 헤더

배포 도구와 홈페이지·도구 모음의 빌드가 같은 공용 코드로 헤더를 넣습니다. 저장소에는 `_headers` 파일을 두지 않습니다. 도구 모음은 `scripts/release.config.mjs` 대신 [`tool.json`](https://github.com/yimsemin/subproject-tools/blob/main/docs/adding-a-tool.md#보안-헤더-예외)에 예외를 적습니다. 기본값은 자기 출처의 파일만 허용하므로, 더 필요한 출처만 `scripts/release.config.mjs`에 이유와 함께 적습니다.

```js
languages: ["ko", "en"],
security: {
  // WebAssembly 실행
  csp: { "script-src": ["'wasm-unsafe-eval'"], "img-src": ["blob:"] },
  // 앱 전체에 더하거나 바꿀 헤더
  headers: { "Referrer-Policy": "no-referrer" },
  // 일부 경로에만 더할 헤더
  paths: { "fonts/*": { "Cache-Control": "public, max-age=31536000, immutable" } },
},
```

- 인라인 스크립트와 `eval`은 예외로도 허용하지 않습니다. 기본값과 허용하는 예외는 [`shared/headers/headers.mjs`](../shared/headers/headers.mjs)에 있습니다.
- 로컬에서 같은 헤더로 확인하려면 `import { headersFile } from "subproject/headers"`를 쓰고, 결과를 배포할 폴더에 남기지 않습니다.
- 예외를 바꾸면 해당 기능을 실제 헤더가 적용된 화면에서 확인합니다. 작업자 안에서 부르는 주소와 `blob:` 파일도 확인합니다.

## 검색과 공유

- 제목은 `{기능} | {앱 이름}`입니다. 언어 화면마다 번역한 제목과 설명을 둡니다.
- 한국어 `index.html`에는 `description`, `og:type`·`site_name`·`locale`·`title`·`description`·`url`·`image`·`image:alt`, `twitter:card`(`summary_large_image`)와 아이콘을 적습니다. 영어 문구는 `localizePages`의 `pages.en`에 적습니다. `canonical`과 `hreflang`은 빌드가 넣습니다.
- 배포 도구가 이 항목을 검사하고 빠지면 배포를 멈춥니다. 앱의 빌드 시험에서도 `subproject/page`의 `checkPage`로 미리 확인할 수 있습니다.
- `robots.txt`와 `sitemap.xml`은 앱에 두지 않습니다. 이 저장소가 [수집 규칙](cloudflare-cutover.md#robotstxt)과 `/tools/` 밖 앱의 사이트맵을 관리합니다. [프로젝트 목록](../src/data/projects.json)에 `url`을 등록하면 사이트맵에 들어갑니다.

## 공유 이미지

링크 미리보기용 1200×630 PNG입니다. 앱 폴더에 `og-image.png`(한국어)와 `og-image-en.png`(영어)로 두고, 아래 함수로 만들어 저장소에 커밋합니다. 설치한 Chrome이 필요합니다.

```js
import { makeShareImages } from "subproject/share-image";

makeShareImages([
  { out: "og-image.png", name: "앱 이름", title: ["제목 첫 줄", "둘째 줄"], address: "subproject.kr/<slug>", icon: "icon.svg" },
]);
```

배경 그림이 있으면 `icon` 대신 `art`에 적습니다. 왼쪽 절반이 빈 1536×1024 그림이며, 그림 기준은 [공유 이미지 안내](https://github.com/yimsemin/subproject-tools/blob/main/docs/share-image.md)를 따릅니다.

## 글꼴

`font-family: var(--sp-font-sans)`와 `var(--sp-font-mono)`를 기본으로 씁니다. 다른 글꼴이 필요하면 파일을 앱과 함께 배포합니다. 외부 글꼴 주소는 쓰지 않습니다.
