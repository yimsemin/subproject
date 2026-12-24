# AGENTS.md

## “subproject 참고해”의 작업 순서

요청에 “subproject 참고해” 또는 “subproject 기준으로”가 있으면, 홈페이지 저장소에서 모든 작업을 하라는 뜻이 아니라 다음 순서로 담당 저장소와 문서를 찾으라는 뜻이다.

**`/tools/` 도구는 `subproject-tools`부터 본다.** 공개 주소가 `subproject.kr/tools/<slug>/`이면 코드 저장소가 따로 있어도 [`subproject-tools`](https://github.com/yimsemin/subproject-tools)의 작업 지침과 [공통 기준](https://github.com/yimsemin/subproject-tools/blob/main/docs/tool-standard.md)을 먼저 따른다. 화면·설정·`llms.txt`·검색 같은 공통 속성, 공용 구성요소, 등록과 배포 절차를 그곳에서 안내한다. 이 저장소의 문서는 그곳에서 링크한 것만 본다. 그 밖의 도구는 아래 순서를 따른다.

1. **새 도구**: [저장소·주소·배포 기준](docs/tool-placement.md)으로 공개 주소, 코드 저장소, 운영 Worker를 각각 결정한다. 결정하기 전에는 저장소를 만들거나 홈페이지 목록에 먼저 등록하지 않는다.
2. **기존 도구**: [운영 지도](docs/cloudflare-cutover.md#현재-운영-지도)로 담당 저장소·Worker를 찾고, 해당 저장소의 작업 지침과 도구 README를 따른다. 홈페이지 목록과 공용 홈 버튼만 이 저장소에서 수정한다.
3. **배포·주소·공용 자산**: [앱 공통 기준](docs/app-standard.md), [운영과 복구](docs/cloudflare-cutover.md#배포와-복구), [언어 주소와 화면 문구](docs/shared-language.md), [공용 홈 버튼](docs/shared-launcher.md)을 따른다. “참고” 자체를 운영 배포, DNS 변경 또는 이전 주소 종료의 승인으로 해석하지 않는다.

## 프로젝트

- **의도**: subproject.kr은 만든 프로젝트를 소개하고 연결하는 허브 홈페이지다. 운영은 [Cloudflare Workers](docs/cloudflare-cutover.md#현재-운영-지도)에서 제공한다.
- **핵심 방향**(사용자 확정): 반복되고 귀찮고 시간이 걸리는 업무를 줄이는 도구를 모으고, 브라우저에서 바로 써 볼 수 있는 도구를 앞세운다.
- **사용자**: 1순위 채용·협업 제안자, 2순위 도구 사용자.
- **성공 기준**: 처음 온 사람이 한 화면에서 무엇을 만드는 사람인지, 어떤 프로젝트가 지금 쓸 수 있는지 알고 해당 주소로 이동한다. 한국어와 영어를 모두 제공한다.
- **하지 않을 것**: 로그인·DB·분석 도구, 프로젝트별 상세 페이지(각 작업 화면은 담당 저장소가 배포한다).

## 실행과 검증

- [로컬 실행과 검증](README.md#실행), [홈페이지 배포](docs/cloudflare-cutover.md#홈페이지-배포)를 따른다. 푸시 전에는 `npm run check`를 실행한다.
- 이미 실행 중인 미리보기가 있으면 안내하고 기존 주소를 연다. 새로 실행할 때 기본 포트가 사용 중이면 다음 포트를 고른다. Node.js가 없으면 설치를 안내하고 멈추며, 서버가 종료되면 이를 알린다.

## 구조와 콘텐츠 규칙

- `src/data/projects.json`이 프로젝트 목록의 정본이다. 항목 하나가 한 프로젝트이며 `listed: false`면 사이트에 나오지 않는다. 비공개 저장소(`visibility: private`)에는 `repo` 링크를 둘 수 없다(검사가 막는다).
- 홈은 표 두 개로 프로젝트를 보여준다. 공개 주소가 `https://subproject.kr/tools/`로 시작하는 프로젝트는 자동으로 "subProject Tools" 표에, 나머지는 "프로젝트" 표에 나온다. 프로젝트 수 문구와 분류·아카이브 필터는 두 표를 합산해 적용하고, 필터로 항목이 모두 사라진 표는 구역째 숨긴다.
- 상태는 `available`(지금 쓸 수 있음), `building`(만드는 중), `archived`(개발 중단) 세 가지뿐이다. 이 밖의 상태를 늘리지 않는다.
- 분류(`category`)는 프로젝트당 하나이며 이름 왼쪽의 아이콘으로 표시한다(아카이브는 회색). 분류별·아카이브 필터에는 아이콘과 글자를 함께 쓴다. 상태는 `archived`만 "(아카이브)"로 표시한다. 일반 상태·저장소 공개 여부는 표시하지 않으며, 링크가 있는 프로젝트에만 웹 링크(지구본)·GitHub 아이콘을 제공한다.
- 아이콘은 `scripts/icons.mjs`의 인라인 SVG만 쓴다. 출처와 라이선스는 그 파일 주석에 적고, 새 아이콘을 추가할 때도 같은 곳에 적는다.
- 브랜드 표기는 `subProject`로 통일하고, 한글이 필요한 경우 `서브프로젝트`로 붙여 쓴다. 기본 색상은 `#0CCCCC`이며, 제공받은 밝은·어두운 배경용 로고와 파비콘을 사용한다.
- 홈은 `/`가 한국어, `/en/`이 영어이며 둘 다 정적 자산이다. Pages 호환 빌드와 Workers 빌드가 같은 화면을 만든다. 예전 `/?lang=en` 링크는 Worker가 다른 쿼리를 보존해 `/en/`으로 임시 리디렉션한다(`scripts/build.mjs`, `src/worker.mjs`).
- 프로젝트 이름은 한국어 이름과 영어 이름이 다를 때만 `nameEn`을 쓴다. 같은 출처의 공개 프로젝트가 `/en/` 주소를 제공하면 `linkLanguages`에 언어를 적는다. 영어 목록의 링크는 그 주소로 직접 연결한다. [언어 주소 규칙](docs/shared-language.md#주소와-언어-결정)을 따른다.
- `src/static/`은 정적 배포 자산으로 복사된다. 외부 폰트·CDN 없이 로컬 자산만 쓴다. [공용 홈 버튼](docs/shared-launcher.md)의 변경과 배포는 이 저장소에서 관리한다.
- 회사·고객 이름, 내부 주소, 개인 연락처는 소개 문구에 넣지 않는다. 이메일은 `src/data/site.json`의 `email`을 채우면 소개 구역에 나타난다.

## UI와 사용자 문구

- 첫 방문자가 진행 중·완료·결과 없음 상태를 알 수 있게 한다. 화면 전반에 같은 용어와 단위를 쓰고 내부 용어는 숨긴다.
- 글자 크기·굵기와 일관된 간격으로 영역을 구분한다. 글자는 12pt 이상으로 하고 한국어는 어절 단위로 줄바꿈한다.
- 한국어·영어 사이트 문구는 `src/i18n/ko.json`·`en.json`에 둔다. 프로젝트 소개는 항목의 `summary.ko`·`summary.en`에 둔다.
- 한 개념에는 한 용어를 쓴다. 화면 용어는 프로젝트(Project), subProject Tools(한·영 공통), 아카이브(Archived)다. 버튼·메뉴·명령을 안내할 때는 실제 이름을 인용한다. 동작 분기는 표시 문구와 분리하고 오류는 안정적인 영문 종류 코드나 종료 코드로 구분한다.
- 안내는 사용자가 판단하거나 행동하는 데 필요한 것만 짧게 쓴다. 화면에 이미 보이는 것의 설명, 구현 방식, 변명은 쓰지 않는다.

## 브랜치 운영

- 운영 반영 전에 검증하는 브랜치로 `develop`을 유지한다. 작업 브랜치는 최신 `develop`에서 만들고 `develop`에 squash 병합한다.
- 프로덕션은 `develop` → `main` PR을 merge commit으로 병합해 갱신한다. `develop`을 거치지 않은 변경이 `main`에 생긴 경우에만 `main` → `develop` PR을 만든다.
- 버전은 앱과 도구가 함께 쓰는 공용 요소(`shared/`, `.github/actions/static-worker-release/`, `src/static/_shared/`)에 붙인다. 홈페이지 화면과 프로젝트 목록의 변경은 버전과 변경 이력 없이 배포한다.
- 공용 요소가 바뀌면 같은 PR에서 [CHANGELOG.md](CHANGELOG.md)의 `[Unreleased]`에 바뀐 점과 앱에서 할 일을 적는다. 앱이 새 버전으로 갱신해야 할 때 릴리스를 제안하고, 요청받으면 진행한다. 새 기능이 있거나 앱의 설정·코드를 고쳐야 하면 minor, 앱을 고치지 않고 갱신만 하면 되면 patch를 올린다.
- 릴리스할 때는 `package.json`의 버전과 변경 이력을 갱신하고 `npm run check`를 실행한다. `develop` → `main` 병합 커밋의 배포를 확인한 뒤 annotated 태그 `vX.Y.Z`를 달고 같은 이름으로 GitHub Release를 발행한다. 앱은 이 태그로 공용 코드를 설치하므로 발행한 태그는 옮기지 않는다.

커밋·PR 제목은 영어를 권장한다.

<!-- ysm-baseline:start rev=3136399305 -->
## 공통 작업 규칙

이 구역은 [`ysm-skills` 프로젝트 적용 표준](https://github.com/yimsemin/ysm-skills/blob/main/baseline/project-standard.md)에 따라 갱신한다. 프로젝트 고유 규칙과 채택한 [조건부 기준](https://github.com/yimsemin/ysm-skills/blob/main/baseline/conditional-rules.md)은 관리 구역 밖에 둔다.

- Git 훅은 `core.hooksPath=.githooks`로 활성화한다. 커밋 메시지와 PR 제목·본문에는 기여자와 봇 모두 AI 표식·트레일러를 넣지 않는다.
- 저장소 내부 작업 브랜치는 `feat/`, `fix/`, `docs/`, `chore/`, `ci/` 뒤에 kebab-case를 권장한다. 커밋·PR 제목은 `<type>(<선택 scope>): <요약>` 형식을 따른다.
- `main`과 `develop`은 PR로 갱신한다. `main`의 첫 커밋과 쓰기 권한자가 한 명인 저장소의 직행 선언은 예외다. 보호 브랜치와 태그의 강제 변경은 팀의 승인과 [표준에 명시된 보호 절차](https://github.com/yimsemin/ysm-skills/blob/main/baseline/project-standard.md#git-예외와-프로젝트별-설정)를 따른다.
- Dependabot이 지원하는 의존성 또는 외부 GitHub Actions를 실제로 사용하는 활성 저장소에는 Dependabot을 설정한다. Dependabot PR은 유지관리자가 검토 후 승인해 병합하고 작업 브랜치를 정리한다. 자동 병합은 금지한다.
- 프로젝트 전용 의존성, 가상환경, 캐시와 생성물을 프로젝트 폴더에 둔다. 폴더를 삭제하면 프로젝트 전용 설치물과 파일도 함께 삭제되는 구성을 유지한다.
- 기술 CI는 [자동 검증 범위](https://github.com/yimsemin/ysm-skills/blob/main/docs/project-operating-guide.md#자동-검증-범위-정하기)에 따라 최소로 실행한다. 문서와 설명 문구만 바뀌면 생략하고, 같은 검사를 PR·병합·태그마다 반복하지 않는다.
- 비밀값과 개인·운영 데이터는 Git에 넣지 않는다. GitHub Actions는 기본 읽기 권한을 쓰고 필요한 작업에만 쓰기 권한을 준다. 포크 PR에 시크릿을 노출하지 않는다.
<!-- ysm-baseline:end -->
