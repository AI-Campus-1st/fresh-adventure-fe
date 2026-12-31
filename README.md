# fresh-adventure-fe

fresh-adventure의 프런트엔드 레포입니다 (Public).

## 목적과 범위

- 사용자 화면과 사용자 경험
- 대시보드 표시와 데이터 시각화
- 백엔드 API(`fresh-adventure-be`) 연동

## 폴더 구조 (잠정)

```text
public/         정적 이미지, 아이콘, 폰트
src/
├── app/        앱 진입점과 공통 설정(provider)
├── pages/      페이지 단위 화면
├── layouts/    공통 레이아웃
├── components/ common, charts, dashboard, feedback
├── features/   기능별 모듈
├── services/api/ 백엔드 API 클라이언트
├── hooks/ types/ utils/ constants/ styles/
tests/          unit, integration, e2e
docs/           레포 내부 문서
```

기술 스택은 메인 레포 [TECHSTACK](https://github.com/AI-Campus-1st/fresh-adventure/blob/main/docs/architecture/TECHSTACK.md) §4.7을 따릅니다: React + TypeScript + Vite, Node.js 24 LTS·npm, Apache ECharts. 라우팅 방식이 정해질 때까지 `src/app/`과 `src/pages/`는 함께 둡니다.

## 화면 구성

화면 구성과 개수는 MVP·PRD 단계에서 정합니다. 기준 문서는 메인 레포의 [PTS](https://github.com/AI-Campus-1st/fresh-adventure/blob/main/docs/planning/PTS.md)입니다.

## 관련 레포

| 레포 | 공개 | 역할 |
| --- | --- | --- |
| [fresh-adventure](https://github.com/AI-Campus-1st/fresh-adventure) | Public | 프로젝트 문서, 관리, 공유 계약(데이터·API), 산출물 |
| [fresh-adventure-data](https://github.com/AI-Campus-1st/fresh-adventure-data) | Private | 데이터 수집, 전처리, 분석, 검증, 적재 |
| [fresh-adventure-fe](https://github.com/AI-Campus-1st/fresh-adventure-fe) | Public | 사용자 화면, 대시보드, 데이터 시각화 |
| [fresh-adventure-be](https://github.com/AI-Campus-1st/fresh-adventure-be) | Private | API 서비스, DB 조회, 비즈니스 로직, AI·LLM 연동 |

Private 레포는 팀원만 접근할 수 있습니다.

## 현재 상태

- 앱 골격(fe #22): Vite + React + TypeScript, ECharts 설치. 화면은 J08b, 차트는 V03에서 채웁니다.
- 단위 테스트: Vitest(TECHSTACK v0.6 §4.7, main #103 승인). 첫 테스트는 차트 어댑터(`tests/unit/charts/`, CHART_INTERFACE §6)입니다.
- `prototype/`, `prototype-v2/`는 참고용 프로토타입이며 앱 빌드에 포함되지 않습니다.

## 실행

```bash
nvm use            # Node 24 (.nvmrc)
npm ci             # package-lock.json 그대로 설치
cp .env.example .env   # 필요할 때만. 기본값으로도 동작
npm run dev        # http://localhost:5173
```

- 화면은 API를 상대 경로 `/v1`로 부르고, 개발 서버가 `API_PROXY_TARGET`(기본 `http://localhost:8000`)으로 넘깁니다. backend는 data 레포의 공유 Compose로 띄웁니다.
- `npm run dev:demo`: **예시 모드**. be에 아직 없는 API(① 목표 원가 `target-plan`, ② 공급사 be #43, 행사 11번가 `promo-market`)만 개발 서버가 지어낸 예시로 답하고, 나머지는 그대로 backend로 넘깁니다. 로컬 backend는 켜 두세요(목표 원가 숫자는 backend 계산). 공급사는 `예시 A 농원` 같은 가짜 업체이고 메일은 `example.com`이에요. 11번가는 부르지 않아요. 주소 끝에 `?seed=1`을 붙이면 도입 검토 기록·요청·견적 예시가 이 브라우저에 채워져요(예: `http://localhost:5173/?seed=1#/review/F01`). 코드는 `dev/exampleApi.ts`, 빌드에는 들어가지 않아요.
- `npm run build`: 타입 검사 후 `dist/`에 빌드. `npm run typecheck`: 타입 검사만(`src/`, `tests/`).
- `npm test`: 단위 테스트 한 번 실행. `npm run test:watch`: 파일이 바뀔 때마다 다시 실행.

## 보안

이 레포는 **Public**입니다. API 키, LLM 키, DB 정보를 코드나 환경 파일에 넣지 마세요.
프런트엔드 환경변수는 빌드 결과물에 그대로 포함되므로, 공개돼도 되는 값만 사용합니다.

## 문서

- 레포 내부: [docs/README.md](docs/README.md)
- 공유 문서: https://github.com/AI-Campus-1st/fresh-adventure/tree/main/docs
