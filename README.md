# TFT Lab · Set 19.2 (Prismatic Tour)

TFT Set 19.2를 연구하고 플레이 흐름을 실험하는 개인용 도구입니다. 팀 빌더, 콘텐츠 도감(아레나 139개·전략가 2,061개·챔피언 101개), 운영 시뮬레이터(챔피언 해금 시 중앙 Unlocked 카드 연출 포함), 랭크 게임(배치고사·LP·티어 매칭 AI), 메타 참고 자료, 증강 연구, 정찰, 매치 기록을 제공합니다.

- 설치 · 서버 · 로그인 · API 키 **없음**, 외부 라이브러리 **없음**
- `index.html`을 크롬에서 바로 열면 동작 (오프라인 동작)
- GitHub Pages에 그대로 올려도 동작 (서비스 워커로 첫 방문 후 오프라인 캐시)
- 기록은 브라우저 localStorage, 데이터셋 교체본과 백업은 IndexedDB에 저장

> **데이터 상태 (2026-12-21)** — 앱 버전 **2.45.11**, 데이터 버전 **19.2-live.20261221**. 챔피언·특성·아이템·증강은 Riot 19.2 공식 패치(12월 15일)와 12월 18일 중간 조정의 주요 변경값을 반영했으며, 전체 전투 세부 효과까지 완전히 재현한 것은 아니므로 상태를 `partial-live`로 표시합니다. 상점 확률은 19.1d 검증값을 유지(`carryover`), 기본 수입·이자·판매가 등도 확인되지 않은 항목은 이전 값으로 남겼습니다. 기존 **티어덱과 통계덱을 모두 19.2b 데이터로 교체**했습니다. 티어덱은 BunnyMuffins·MetaTFT Pro·LoLCHESS.GG의 19.2b 가이드 기반 16개 조합이고, 통계덱은 TFT Ninja Diamond+ 22개와 OP.GG Platinum+ 42개 공개 조합을 중복 정리해 총 48개로 구성했습니다. 통계덱에는 낮은 성적의 D급 12개와 저픽률 덱도 포함됩니다. 랭크 구간이 다른 두 사이트의 수치는 서로 평균내지 않고 별도 표시합니다. 시뮬레이터 봇도 기존 티어덱 데이터를 직접 읽어 조합을 선택합니다. 랭크 게임에는 현재 티어 수준에 맞춰 의사결정 정확도와 실수율을 조절한 AI 7명이 참가하며, 시뮬레이터 봇은 덱별 목표 별·공유 챔피언 풀의 잔여 수량·다른 플레이어의 경합을 고려해 리롤과 조합 선택을 조절합니다. 다중 캐리 리롤 덱은 목표로 지정된 3성 유닛을 모두 완성해야 레벨업으로 전환합니다. 초반에는 보유 유닛·아이템·보드 강도를 보고 덱 고정을 늦추며, 이후에도 더 나은 조합이 뚜렷하면 전환합니다. 보드의 실제 전투력과 활성 특성 단계, 교체하는 유닛의 손실을 함께 계산해 브론즈 특성을 여러 개 켤지 결정합니다. 스미치는 9레벨에서 비고유 특성 9개를 활성화하는 등 실제 해금 조건을 만족해야 상점에 들어오며, 해금된 7코스트는 5코스트 상점 확률에 섞이되 자동 구매하지 않습니다. 라칸·소나 해금 조건도 봇 전투 기록으로 추적하고, 남작은 작곡가 악기 5종과 말자하 누적 피해 60,000을 달성해야 해금됩니다. 고정 코스트 챔피언 보상은 7코스트 상점 확률과 분리해 5코스트 보상이 7코스트로 바뀌지 않게 했고, 이전 버전 저장 데이터의 누락 필드와 삭제된 챔피언 ID도 정리합니다. 회전초밥은 해금된 일반 챔피언을 유지하면서 7코스트만 제외합니다. 랭크 AI는 배정된 티어와 의사결정 정확도를 일치시킵니다. 실제 유저가 아니라 브라우저 안에서 동작하는 전략 봇이며, 신경망을 사람의 게임 데이터로 재학습한 것은 아닙니다. 최신 메타 지표·아이템 선호·조합 경합·보유 유닛을 반영하는 규칙 기반 의사결정입니다. 자세한 내용: [`docs/META_AI_19_2.md`](docs/META_AI_19_2.md). 자세한 내용: [`docs/DATA_VERIFICATION.md`](docs/DATA_VERIFICATION.md) · [`docs/COSMETIC_CATALOG.md`](docs/COSMETIC_CATALOG.md) · [`docs/AUGMENT_AUDIT_19_2.md`](docs/AUGMENT_AUDIT_19_2.md)

## 실행

**웹 / 앱(PWA)** — https://lejiyo09.github.io/lolchess/
- 처음 한 번 접속하면 이후 **오프라인에서도** 열립니다(서비스 워커 캐시).
- **앱으로 설치**: 오른쪽 위 `⬇ 앱 설치` 버튼, 또는
  - Chrome/Edge(PC·크롬북·안드로이드): 주소창의 설치 아이콘 ⊕ 또는 메뉴 ⋮ → *앱 설치 / 홈 화면에 추가*
  - iPhone/iPad(Safari): 공유 □↑ → *홈 화면에 추가*
- 새 버전을 올리면 앱 안에 "새 버전이 준비됐어 → 지금 적용" 안내가 뜹니다. 기록은 유지됩니다.
- 기록은 기기·브라우저마다 따로 저장됩니다. 다른 기기로 옮길 때는 *Data & Settings → 전체 기록 내보내기/복원*을 쓰세요.

**로컬 파일** — ZIP을 풀고 `index.html`을 크롬으로 열어도 동작합니다(설치 기능만 없음).

### GitHub Pages 설정 (저장소 주인 1회)
저장소 *Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main` / `/ (root)` → Save*. 1~2분 뒤 위 주소로 열립니다. `.nojekyll`이 포함돼 있어 빌드 과정은 없습니다.

### 새 버전 배포 시
`sw.js`의 `VERSION`과 `js/core.js`의 `APP_VERSION`을 올린 뒤 커밋하면 설치된 앱이 새 버전을 감지합니다.

### 멀티플레이 (서버 없이 · 빈 자리는 AI)
운영 시뮬레이터를 친구와 같은 로비에서 할 수 있습니다(최대 8명, 남는 자리는 AI 봇). **따로 서버를 열 필요가 없습니다.**

1. 모두 평소처럼 앱(https://lejiyo09.github.io/lolchess/)을 엽니다.
2. *운영 시뮬레이터 → 멀티플레이*에서 한 명이 **방 만들기**를 누릅니다.
3. 나머지는 방 코드를 입력하고 **참가**를 누릅니다.
4. 방을 만든 사람(호스트)이 **게임 시작**을 누릅니다.

- **방식**: 방을 만든 사람의 브라우저가 방 서버 역할을 합니다(WebRTC P2P). 처음 서로를 찾는 접속 연결에만 PeerJS 무료 공개 중계(0.peerjs.com)를 씁니다. 계정이나 키는 없고, 게임 데이터는 브라우저끼리 직접 주고받습니다.
- **호스트**: 게임이 끝날 때까지 탭을 열어 두세요.
- **인터넷**: 인터넷 연결이 필요합니다. 일부 학교·회사망처럼 P2P를 막는 네트워크에서는 연결이 안 될 수 있습니다.
- **PvP 진행**: 실제 게임처럼 모두 타이머로 진행합니다(넘기기·강제 진행 없음). 계획 시간이 끝나면 호스트가 8자리 대진을 짜고 같은 시드로 모든 전투를 계산합니다. 각자 자기 전투를 같은 시드로 재생합니다(모두 같은 앱 버전이어야 합니다).
- **로비 공통**: 1-1 조우자와 증강 등급 순서는 로비 전체가 같습니다.
- **라운드 타이머**: 실제 게임처럼 계획 30초, 증강 라운드 43/58초, 회전초밥은 선택 쌍마다 6초입니다. 시간이 끝나면 자동으로 진행됩니다. 혼자 할 때도 새 게임 옵션으로 켤 수 있습니다.
- **각자 진행**: 회전초밥·PvE·증강 선택·상점은 각자 화면에서 진행합니다. 챔피언 풀은 모든 자리의 보유 수로 동기화됩니다.
- **연결 끊김**: 연결이 끊긴 플레이어는 마지막 보드로 계속 전투합니다. 호스트가 나가면 나머지는 그 자리에서 AI가 이어받는 로컬 게임으로 계속합니다.
- **(선택) 인터넷 없이 같은 와이파이에서만**: PC에서 아래 명령을 실행하고 그 PC 주소(`http://IP:8787`)로 앱을 연 뒤, 멀티플레이 패널의 *고급*에서 릴레이 서버를 켭니다.

  ```bash
  node server/relay.mjs
  ```

## 메뉴

| # | 메뉴 | 핵심 기능 |
|---|---|---|
| 1 | **Dashboard** | 19.2 데이터 상태, 저장 조합, 시뮬레이션·매치 기록 요약, 주요 변경 사항 |
| 2 | **Team Builder** | 7×4 헥스 보드, 드래그 앤 드롭(로스터→보드/대기석, 보드↔대기석, 스왑), 대기석 9칸, 별 1~3, 아이템 장착/해제·재료 자동 조합·상징 규칙, 레벨별 배치 인원 제한(전략가 아이템 +1), 특성 단계 시각화(브론즈/실버/골드/프리즘), 코스트·특성·해금 필터, 한/영 검색, 해금 상태 관리, Collab 지정, 조합 저장/불러오기/덮어쓰기/복제, 장단점·핵심 아이템 메모, 딜러/탱커 지정, 최대 3개 조합 비교, 배치 변경 전후 비교, PNG 이미지 내보내기, 조합 JSON, **게임 팀 플래너 코드 내보내기·가져오기**(`02…TFTSet19`: 현재 보드 코드 복사, 코드 붙여넣기 → 역할 기반 자동 배치, 저장된 조합 코드 일괄 내보내기·.txt) |
| 3 | **Collection** | 아레나 139개·전략가 2,061개·챔피언 101개 검색 및 상세 정보, 공식 이미지, Khada 3D 모델 검색과 선택형 임베드 뷰어 |
| 4 | **Meta Comps** | **티어덱(19.2b, 16개)**: S/A/B 등급별 메타 조합, 핵심 캐리, 특성, 아이템·추천 증강, 공개 가이드 기반 레벨 운영과 배치 예시 · **통계 덱(19.2b, 48개)**: TFT Ninja Diamond+ 22개 + OP.GG Platinum+ 42개에서 중복 16개 정리, S/A/B/C/D 등급과 D급 12개·저픽률 덱 포함, AVP/Adj AVP·TOP4·1등률·픽률, 출처별 지표 구분 · 덱마다 📋 팀 코드 버튼(최종·레벨별), 티어덱 코드 일괄 내보내기(.txt) |
| 5 | **Game Simulator** | **실전 전투 엔진**(8×7 헥스 아레나에서 실시간 전투 관전: 실제 챔피언 스탯·스킬 수치·아이템 스탯·특성 수치, HP/마나 바·피해 숫자·1×/2×/4×·피해량 미터), **상대 7명 = 기존 19.2b 티어덱 데이터를 읽고 현재 보유 유닛·아이템·체력·로비 경합에 따라 조합을 선택하는 봇**(스테이지 미대면 상대 후보 범위 표시, 최근 상대 회피 매칭, 봇끼리도 전투, 오른쪽 플레이어 목록·다음 상대 검 표시, 플레이어 클릭 시 중앙 전장에 상대 보드 직접 전환, 9칸 읽기 전용 대기석·챔피언 상세, 내 전장 복귀 및 1/3/Esc 정찰 단축키), 전투 시작 시 빈 자리 자동 배치(실제 규칙), **1-1 조우자**(25종, 실제 등장 확률 또는 직접 선택) + 시작 챔피언 → 라운드 진행(PvE·PvP·x-4 회전초밥·증강 2-1/3-2/4-2, 증강 등급 순서는 게임 시작 시 확률표로 결정), 조우자 효과 자동 적용(Gold Subscription·Beat Drop 표, Superstar, Star Attraction, Item Forge 등), 체력·레벨·XP·골드·연승/연패·상점·대기석·아이템·증강 관리, XP 구매/리롤/구매/판매/잠금/배치/아이템 조합, 3장 자동 합성, 공유 풀(7명 봇), 해금 처리(다음 상점 보장), 경쟁 시나리오, 롤다운 확률 계산기(몬테카를로), 판단 포인트 메모, 상황 시나리오 시작, 라운드 시작으로 되돌리기, 복기(레벨 타이밍 vs 가이드), 단축키 D/F/E/Space, 내 보드 팀 코드 복사, **증강 즉시 보상 자동 지급**(아이템·골드·XP·챔피언·소모품, 유물/모루 선택), **소모품**(자석 제거기 시작 5개 + PvE 라운드마다 1개, 재조합기·복제기) |
| 6 | **Augment Lab** | 증강 368개(비활성화 1개 포함) 전체 DB(등급·종류·분류·관련 특성 필터), 현재 상황(라운드·체력·골드·레벨·연속·운영 방향·내 보드 특성) 기반 적합도 비교, 3지선다 선택 연습(먼저 고르고 근거 공개), 증강별 추천 조합/상황 메모/개인 평가, 선택 기록·통계·CSV |
| 7 | **Scouting** | 로비 상대 최대 7명 보드·조합·아이템·메모, 실제 대면 방향(180° 회전) 표시, 내 보드(팀 빌더에서 가져오기), 암살자·광역·딜러 보호 체크(위험 점수·위험 칸 강조), 배치안 A/B 저장·비교, 경쟁 챔피언 장수 계산 |
| 8 | **Decision Training** | 17개 상황 문제(선택지별 0~3점 합리성·해설·기회비용, 복수 정답 허용, 이유 작성·핵심 근거 자기 점검), 실제 데이터로 확률을 계산하는 상황 생성기, 분야별 점수 |
| 9 | **Match History** | 8인 게임 로비 입력, 순위·조합·증강·핵심 아이템·메모·패치 기록, 평균 순위·1등·TOP4, 조합별/패치별/증강별 성적, 최근 추세, CSV 내보내기 |
| 10 | **Data & Settings** | 파일별 세트/패치/출처/업데이트/검증 상태, 데이터 검증·자동 복구, JSON 가져오기(전체 번들/개별 파일/v0.1.0 데이터셋/CommunityDragon) + 변경 내역 미리 보기, 내보내기, IndexedDB 백업(가져오기 전·일일·수동)·복원, 데이터 버전·가져오기 기록, 앱 기록 전체 백업/복원/초기화 |

## 폴더 구조

```
index.html            앱 진입점
css/app.css           다크 테마(남색·보라 + 골드)
js/core.js            유틸, localStorage/IndexedDB, 데이터 관리자(검증·복구·diff), 특성/경제 엔진, 헥스 보드·로스터·아이템 공용 컴포넌트
js/<menu>.js          메뉴별 모듈 (dashboard, builder, collection, sim, augments, scout, drill, records, settings)
js/app.js             부팅·라우터·자동 백업·서비스 워커 등록
js/mp.js              멀티플레이 연결·대기실 (기본: WebRTC P2P / 선택: WebSocket 릴레이)
js/vendor/peerjs.min.js  PeerJS 1.5.4 (MIT, 라이선스 동봉)
server/relay.mjs      (선택) 멀티플레이 릴레이 + 정적 파일 서버 (Node, 의존성 없음)
data/*.json           ★ 패치 데이터 원본 (champions, traits, items, augments, shop-odds, game-rules, patch-info, arenas, tacticians)
data/bundle.js        위 JSON을 file://에서도 읽히도록 감싼 파일 (자동 생성)
tools/build_data.py   tools/sources → data/*.json + bundle.js 생성
tools/sources/        검증에 사용한 원천 스냅샷 (Dev Drop 파싱 결과, CDragon 아이템)
sw.js                 PWA 서비스 워커 (오프라인 캐시·업데이트 안내)
manifest.webmanifest  PWA 매니페스트 (이름·아이콘·바로가기)
icons/                앱 아이콘 (일반/maskable/Apple)
assets/               게임 아트: 챔피언 초상화·스플래시 101 연결, 특성/아이템, 아레나·전략가 원격 썸네일 (오프라인 캐시)\nassets/models/         사용자 제공 GLB 모델 (arenas, tacticians, champions) · models/index.js 자동 생성
js/meta.js            Meta Comps 메뉴
tests/                Playwright 자동 테스트
docs/                 변경 보고서, 데이터 검증, 한계, 테스트 결과
legacy/               v0.1.0 원본 (보존)
```

## 라이브 데이터 · 티어덱 갱신 (개발자용)

한 번에 (Blitz 라이브 피드·티어덱 + tft.ninja 현재 패치 → 변환 → 번들):

```bash
bash tools/refresh_all.sh
```

그다음 `data/`와 `tools/sources/*live*`를 커밋·푸시하면 GitHub Pages가 갱신되고, 앱(서비스 워커 network-first)이 새 데이터를 받습니다. 브라우저에서 다른 사이트 데이터를 직접 받아오는 방식은 CORS(tft.ninja·Blitz 모두 허용 헤더 없음) 때문에 불가능해서, "실시간"은 이 갱신 스크립트로 대신합니다. 롤체지지(lolchess.gg)는 자동 접근을 차단(403)해 사용하지 않습니다.

개별 단계:

```bash
python3 tools/fetch_live_sources.py
```

```bash
python3 tools/update_from_blitz_pbe.py --src tools/sources/blitz_live_set19.json --live 19.2
```

```bash
python3 tools/build_meta_comps.py
```

```bash
python3 tools/build_tier_decks.py
```

```bash
python3 tools/apply_tftflow_set19.py
```

```bash
python3 tools/build_bundle.py
```

```bash
node tests/data_check.js
```

```bash
node tests/multiplayer.js
```

```bash
node tests/timer.js
```

```bash
node tests/mechanics.js
```

(P2P 모드 테스트는 로컬 PeerJS 서버가 필요합니다: `npm i peer` 후 `PEER_BIN=node_modules/.bin/peerjs`. 릴레이 모드는 `MODE=ws`.)

```bash
node tests/planner.js
```

```bash
node tests/sim_rewards.js
```

```bash
node tests/set19.js
```

```bash
node tests/single_file.js
```

### 단일 HTML 파일 (포터블)

`dist/TFT-Lab-Set19.html` 한 파일에 앱 전체(데이터·코드·멀티플레이 라이브러리·CSS)가 들어 있습니다. 서버나 설치 없이 더블클릭으로 열리고 오프라인에서도 동작합니다. 챔피언 초상화는 옆에 `assets/` 폴더가 있을 때만 보이고, 없으면 글자로 표시됩니다. 코드나 데이터를 바꾼 뒤 다시 만들려면:

```bash
python3 tools/build_single.py
```

`update_from_blitz_pbe.py`는 직전 `data/`와 비교해 **PBE 밸런스 변경 내역**을 `patch-info.json`(`balanceChanges`)에 기록하고 대시보드에 표시합니다. `build_bundle.py`는 `data/bundle.js`와 아트 목록(`assets/index.js`, `assets/files.json`)을 만듭니다.

## 패치가 바뀌었을 때 (데이터만 교체)

**방법 A — 앱 안에서 (권장)**: Data & Settings → `JSON 가져오기`
- 수정한 `champions.json` 등 개별 파일 또는 전체 번들 선택 → 검증 결과와 변경 내역 확인 → 적용
- 또는 CommunityDragon `https://raw.communitydragon.org/pbe/cdragon/tft/en_us.json`(PBE) / `.../latest/...`(라이브)를 내려받아 그대로 가져오기 → `TFTSet19` 선택 → 상태(pbe/live)·패치 표기 입력
- 적용 전 현재 데이터셋은 자동 백업되고, 언제든 "내장 데이터로 되돌리기" 가능

**방법 A-2 — 자동 업데이트 스크립트 (CommunityDragon)**:

```bash
python3 tools/update_from_cdragon.py --check
```

```bash
python3 tools/update_from_cdragon.py
```

```bash
node tests/data_check.js
```

```bash
node tests/multiplayer.js
```

(P2P 모드 테스트는 로컬 PeerJS 서버가 필요합니다: `npm i peer` 후 `PEER_BIN=node_modules/.bin/peerjs`. 릴레이 모드는 `MODE=ws`.)

`--check`는 PBE에 `TFTSet19`이 있으면 종료 코드 0, 없으면 3을 돌려줍니다. 업데이트는 챔피언·특성(단계별 수치 포함)·증강(수치 포함)·아이템을 게임 파일 값으로 바꾸고, CDragon에 없는 해금 조건·한국어 이름·특성 메모는 이름이 같으면 유지합니다. 상점 확률·경제 규칙은 CDragon에 없어 그대로 둡니다. 라이브 반영 후에는 `--channel latest --status live --patch "19.1 live"`로 실행하세요.

**방법 B — 파일 교체 (배포용)**: `data/*.json` 수정 → `python3 tools/build_data.py`(또는 JSON만 수정했다면 `bundle.js` 재생성 필요) → 배포

각 데이터 파일의 `meta`에는 `set`, `patch`, `source`, `updated`, `status`가 있습니다. 상태 값: `live` / `pbe` / `preview` / `carryover` / `training-model` / `unverified`.

## 실제 규칙 vs 훈련용 모델

| 실제 데이터 규칙 (data에서 읽음) | 훈련용 모델 (UI에 표시) |
|---|---|
| 전투(실전 전투 모드): 챔피언 기본 스탯·별 배율(체력 ×1.8 / 공격력 ×1.5), 스킬 텍스트의 수치(AP/AD x/y/z, 회복·보호막·기절), 아이템 스탯 줄 + 일부 효과, 활성 특성 단계 수치 · 봇 보드: 티어덱의 레벨별 실제 배치 · 기본 수입(1-2:2, 1-3:2, 1-4:3, 2-1:4, 이후 5), 이자(10G당 1, 최대 5), 연속 보너스(2-4:1, 5:2, 6+:3), PvP 승리 +1, XP 표·4G=4XP·라운드당 2XP, 레벨별 상점 확률, 챔피언 풀 크기, 판매가, 스테이지 피해 + 생존 유닛 수, 라운드 구조, 증강 라운드, 3장 합성, 아이템 조합표, 상징 장착 규칙 | 전투 규칙 일부(이동 0.5초/칸, 공격당 마나 10, 피격 마나 1%+3%, 기본 치명타 25%/140%, 30초+연장 15초, 스킬 대상/범위 추정, 수치 없는 스킬 기본값), 봇의 성장 속도(별·아이템 수), PvE 몬스터 스탯과 PvE 패배 피해, '자동 추정' 모드의 승률 모델, PvE 전리품, 회전초밥 구성, 증강 등급, 다른 플레이어의 풀 사용량, 증강 적합도·정찰 위험 점수(휴리스틱), 회전초밥 라운드 수입/XP(출처 불명확 → 끔) |

## 테스트

```bash
node tests/functional.js
```

```bash
node tests/http_offline.js
```

```bash
node tests/pwa.js
```

```bash
node tests/encounters.js
```

```bash
node tests/data_check.js
```

```bash
node tests/multiplayer.js
```

(P2P 모드 테스트는 로컬 PeerJS 서버가 필요합니다: `npm i peer` 후 `PEER_BIN=node_modules/.bin/peerjs`. 릴레이 모드는 `MODE=ws`.)

최근 결과: **95/95 통과** + HTTP/오프라인 테스트 통과 → [`docs/TEST_RESULTS.md`](docs/TEST_RESULTS.md)

## 문서

- [`docs/CHANGES.md`](docs/CHANGES.md) — 변경 사항 보고서 (v0.1.0 → v2.0.0)
- [`docs/DATA_VERIFICATION.md`](docs/DATA_VERIFICATION.md) — Set 19 데이터 검증 보고서
- [`docs/LIMITATIONS.md`](docs/LIMITATIONS.md) — 미구현 기능 및 한계
- [`docs/TEST_RESULTS.md`](docs/TEST_RESULTS.md) — 테스트 결과

## 출처

- 소모품 아이콘: Riot TFT Data Dragon 16.24.1 리소스(https://developer.riotgames.com/docs/tft) · 아이콘 파일 미러(https://github.com/noxelisdev/TFT_DDragon). 음반 계약서·바이어스·소나의 쿠키는 프로젝트 전용 SVG 아이콘.
- Set 19 규칙 표(조우자·증강 등급·회전초밥·상점 확률·풀·XP·피해·Gold Subscription·Beat Drop): tftflow.com — https://tftflow.com/tables/set19
- PBE 메타 덱 통계: tft.ninja PBE comps — https://tft.ninja/comps?e=pbe
- PBE 게임 데이터: Blitz.gg Set 19 공개 페이지 내장 데이터 — https://blitz.gg/tft/set19
- 게임 아트: 챔피언 초상화·특성 아이콘(tft.ninja 제공 Set 19 이미지), 아이템 아이콘(CommunityDragon 게임 파일). 모든 게임 아트의 권리는 Riot Games에 있습니다.

- Riot Games Set 19 Dev Drop(2026-11-15) — TFT Ninja 전사본: https://tft.ninja/sets/19/units · /traits · /augments
- 패치 일정: https://tft.ninja/guides/news/set-19-release-date
- CommunityDragon (아이템 조합표·한국어 이름, live 16.22 / Set 18): https://raw.communitydragon.org/latest/cdragon/tft/
- 공식 한글 명칭·설명: Blitz.gg 한국어 페이지 내장 ko_kr 게임 텍스트(https://blitz.gg/ko/tft/comps), Riot 19.1/19.2 한국어 패치 노트, CommunityDragon 게임 문자열 표(ko_kr) — `tools/apply_korean.py`
- League of Legends Wiki (TFT:Gold, TFT:Experience): https://wiki.leagueoflegends.com/en-us/TFT:Gold
- TFT Ninja 메커닉 가이드 (Set 18 기준 상점 확률·XP·경제·피해): https://tft.ninja/guides/game-mechanics

TFT Lab은 비공식 팬 제작 도구이며 Riot Games의 승인·후원을 받지 않았습니다. Teamfight Tactics 및 관련 자산의 권리는 Riot Games에 있습니다.
