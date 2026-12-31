# 오늘 뭐 하지 — 웹 화면 (1단계)

모인 인원과 친구들의 취향으로 함께 할 게임을 추천하고, 비밀 투표로 정한다. 서버 없이 돌아간다.

| 폴더 | 내용 |
|---|---|
| `shared/` | 추천 계산과 투표 규칙. 나중에 Lambda도 같은 파일을 쓴다 |
| `src/` | 화면 (React + Vite) |
| `scripts/` | 스팀에서 게임, 태그, 가격을 모으는 프로그램 |
| `public/games.json`, `tags.json` | 수집 결과. 매일 GitHub Actions(`update-games.yml`)가 고친다 |
| `data/tag-config.json` | 빼는 소프트웨어용 태그와 성인용 태그 번호, 스팀에는 게임으로 올라와 있지만 게임이 아닌 상품 번호(`notGames`) |
| `data/players.json` | 인터넷에서 검색해 확인한 최대 인원과 그 출처. 수집 프로그램이 `games.json`에 넣는다 |

```bash
npm install        # 처음 한 번
npm run dev        # 화면 열어 보기
npm test           # 추천, 투표, 수집 시험
npm run build      # dist/ 만들기
npm run collect    # 게임 목록 새로 모으기 (10분 안팎)
```

- 다른 주소에 올릴 때는 `SITE_URL=https://주소/ npm run build`로 빌드해야 링크 미리보기 그림이 나온다.
- 스팀 밖 게임을 손으로 더할 때는 `id`를 `x-이름`으로, `voteNo`를 아직 안 쓴 다음 번호로 적는다. 한 번 정한 `voteNo`는 바꾸지 않는다. 투표 링크가 이 번호를 쓴다.
- 인원을 직접 확인한 게임은 `playersSource`를 `checked`로 적는다. 그러면 수집 프로그램이 이름, 설명, 인원을 덮어쓰지 않는다.
- 태그 칸에 먼저 보여주지 않을 태그(멀티플레이어, 3D처럼 취향을 고르는 데 도움이 안 되는 것)는 `shared/tags.js`에 적는다.
- 모드로 인원을 늘릴 수 있는 게임은 `shared/mods.js`에 스팀 앱 번호와 모드가 필요해지는 인원을 적는다.
