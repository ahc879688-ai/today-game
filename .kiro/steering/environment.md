---
inclusion: always
---

# 오늘 뭐 하지 — 사용 환경 (environment.md)

이 문서에는 쓸 도구와 비밀값을 다루는 원칙만 적는다. **API 키, 비밀번호, 토큰 값은 절대 적지 않는다.**

## 개발 도구

| 도구 | 용도 |
|---|---|
| AWS Kiro | 설계 문서를 바탕으로 개발 |
| Node.js 22 | 웹 화면 빌드, Lambda 실행 환경, 수집 프로그램 |
| React + Vite | 웹 화면 |
| Git, GitHub | 코드 보관. 저장소: `ahc879688-ai/today-game` (공개) |
| Chrome, 휴대폰 브라우저 | 화면 확인 |

## 1단계 환경 (서버 없음)

| 항목 | 지금 쓰는 것 |
|---|---|
| 호스팅 | GitHub Pages (`https://ahc879688-ai.github.io/today-game/`) |
| 예약 작업 | GitHub Actions (매일 새벽, 게임 목록과 가격 수집) |
| 데이터 | `games.json` (저장소 안의 정적 파일) |

1단계 호스팅을 그대로 둘지는 design.md "정하지 않은 것" 1번에서 정한다.

## 2~4단계 환경 (AWS)

| 항목 | 서비스 |
|---|---|
| 리전 | 서울 (ap-northeast-2) |
| 서버 코드 | AWS Lambda (Node.js 22) |
| 요청 입구 | Amazon API Gateway (HTTP API) |
| 데이터베이스 | Amazon DynamoDB (테이블 하나, TTL 사용) |
| 비밀값 보관 | AWS Systems Manager Parameter Store (SecureString) |
| 예약 작업 | Amazon EventBridge Scheduler (검증 기록의 다음 날 플레이 시간 확인) |
| 배포 | AWS SAM 또는 Kiro가 만든 배포 설정 |
| 로그 | Amazon CloudWatch Logs |

### 요금 주의

- 새 AWS 계정은 크레딧을 받고, Lambda와 DynamoDB는 매달 무료 사용량이 있다. API Gateway는 크레딧에서 빠진다.
- 무료 요금제(Free plan)는 크레딧이 끝나면 요금을 받는 대신 계정이 닫힌다. 유료 요금제는 쓴 만큼 요금이 나간다.
- AWS Budgets로 요금 알림을 꼭 설정한다.
- 요금 조건은 바뀔 수 있으니 계정을 만들 때 AWS 공식 페이지에서 다시 확인한다.

## 외부 서비스

| 서비스 | 용도 | 키 필요 |
|---|---|---|
| Steam 로그인 (OpenID 2.0) | 로그인, SteamID 확인 | 아니요 |
| Steam Web API | 보유 게임, 플레이 시간 | **예** (Steam Web API 키) |
| 스팀 상점 정보 | 게임 정보, 게임 태그, 이미지, 가격 | 아니요 (공식 문서가 없는 주소라 바뀔 수 있음) |
| 스팀 태그 목록 | 전체 태그 번호와 한국어 이름 (`store.steampowered.com/tagdata/populartags/koreana`) | 아니요 (공식 문서가 없는 주소라 바뀔 수 있음) |
| 스팀 이미지 서버 | 스팀 게임 대표 이미지 | 아니요 |
| 게임 공식 사이트 | 스팀 밖 게임 대표 이미지 | 아니요 |
| Google Fonts | Do Hyeon, IBM Plex Sans KR | 아니요 |
| 본인확인 업체 (미정) | 성인 인증 (휴대폰, 신용카드) | **예** (업체와 계약 후 받는 키. 서버에만 둔다) |

## 비밀값 원칙

| 비밀값 | 보관 위치 | 이름 |
|---|---|---|
| Steam Web API 키 | Parameter Store | `/today-game/steam-api-key` |
| 세션 서명 비밀값 | Parameter Store | `/today-game/session-secret` |
| 본인확인 업체 키 | Parameter Store | `/today-game/identity-key` |

- 비밀값은 Parameter Store에만 둔다. 코드, 저장소, 문서, 브라우저, 채팅에 붙이지 않는다.
- 저장소가 공개이므로, 커밋 전에 비밀값이 들어가지 않았는지 확인한다. `.env` 파일은 `.gitignore`에 넣는다.
- Lambda만 비밀값을 읽을 수 있게 권한을 좁힌다.
- 비밀값이 새어 나갔으면 바로 새로 발급하고 예전 값을 지운다.

## 지켜야 할 약관

- Steam Web API 키는 비밀로 지켜야 하므로 Steam 호출은 서버에서만 한다.
- "Steam으로 로그인" 버튼은 스팀이 제공하는 버튼 그림을 쓴다.
- 이 프로젝트는 상업적으로 이용하지 않는다.
- 게임 이미지는 복사해 두지 않고 스팀과 공식 사이트의 원래 주소에서 불러온다.
- 데이터는 30일 보관한 뒤 지운다.
- 성인 인증 결과는 성인 여부와 인증 시각만 저장하고, 본인확인 정보는 저장하지 않는다.
