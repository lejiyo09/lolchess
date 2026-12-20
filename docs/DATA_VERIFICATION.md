# Set 19 데이터 검증 보고서

> **최신 상태 (2026-12-20): TFT 19.2 라이브 패치 노트와 2026-12-18 중간 조정 반영.** 챔피언·특성·아이템·증강의 변경된 수치를 Riot 공식 19.2 노트와 대조해 업데이트했습니다. 기준 데이터의 나머지 상세 항목은 2026-12-13 Blitz 19.1d 피드에서 유지했습니다.

- 현재 앱 버전: `2.15.0` · 데이터 버전: `19.2-live.20261220`
- 통계 덱: Blitz 19.1d / tft.ninja 19.1c 자료 유지(19.2 통계 아님).
- 원칙: 확인되지 않은 값은 추정으로 표시하거나 미구현으로 남깁니다. 19.2 패치 노트에 없는 수치를 임의로 보충하지 않습니다.

**아래 1~7절은 데이터 수집 초기의 검증 이력입니다. 현재 패치 상태는 8절을 기준으로 확인하세요.**

## 1. 초기 데이터 수집 당시의 사실관계 (이력)

| 항목 | 날짜 | 상태 | 출처 |
|---|---|---|---|
| Set 18 마지막 정규 패치 18.6 | 2026-11-04 | 라이브 | tft.ninja release-date |
| Set 19 Dev Drop (챔피언 94 · 특성 47 · 증강 330) | 2026-11-15 | 공개됨 | Riot Dev Drop → tft.ninja |
| Set 19 PBE | 2026-11-17 | **추정**(Riot 미발표) | tft.ninja |
| 19.1 (Set 19 출시) | 2026-12-02 | Riot 확정 | tft.ninja (일부 매체는 12-01 표기) |
| 19.2 (대회 기준 패치) | 2026-12-15 | 일정상 예정 | Riot 패치 일정 (tft.ninja 인용) |

**결론: 대회 기준인 19.2 라이브 데이터는 아직 존재하지 않는다.** 따라서 이 프로그램은 "사전 공개 + 이전 세트 규칙" 데이터로 동작하며, 화면 곳곳(헤더·대시보드·데이터 설정·각 패널)에 그 상태를 표시한다.

CommunityDragon 확인 결과(2026-11-17): `pbe` = 16.23(Set 18까지), `latest` = 16.22(Set 18). **Set 19 데이터 미포함.** PBE 반영 후 앱의 CommunityDragon 가져오기로 교체 가능.

## 2. 항목별 검증 결과

### 챔피언 (champions.json) — `preview`
- Dev Drop 전사본(tft.ninja, 2026-11-15)과 v0.1.0 데이터 94명을 **필드 단위로 대조 → 코스트·특성·역할·해금 여부 100% 일치**.
- 코스트 분포: 1코 15 · 2코 18 · 3코 16 · 4코 22 · 5코 19 · 7코 4 = 94, 해금형 36.
- 추가: 해금 조건 원문 36개, 효과 태그(CC/치유 등), 한국어 이름 93개(CommunityDragon `ko_kr`에서 apiName으로 매칭 90 + LoL 공식명 카서스/아칼리 3). **Locke는 한국어 공식명을 확인하지 못해 영문 유지.**
- 미포함(비공개): 체력·공격력 등 스탯, 스킬 수치.

### 특성 (traits.json) — `preview`
- 47개(일반 27 + 고유 20) 설명과 단계별 효과 문장(Riot 원문) 수록. **수치(%·스탯)는 Dev Drop에서 비공개.**
- v0.1.0 대비 수정:
  - **True Damage**: v0.1.0의 `10` 단계는 원문에 없음 → 제거. A-Side(승리)/B-Side(패배) 각각 3/5 단계. 프리즘 단계는 Prismatic Tour 증강 퀘스트로 해금(설명 원문).
  - **Collab**: v0.1.0은 고유 특성(1)로 처리 → 원문상 3/5 단계이며 "게임마다 다른 챔피언이 Collab을 얻음" → `rotating` 타입으로 수정, 팀 빌더에서 수동 지정.
  - **Pentakill**: 원문에 7이 두 번(두 번째 = MOSH PIT 프리즘) → 일반 3/5/7 + 프리즘 7로 분리.
  - **K/DA**: "총 별 레벨에 따라 곡 발매" → 유닛 수가 아니라 **별 레벨 합**으로 집계(`countMode: stars`).
- 확인 필요(노트로 표시): Rock 단계 활성 기준(유닛 수로 계산 중), Gu Feng 레벨 11 경로.
- 한국어 특성명은 이전 세트와 같은 apiName이 확인된 5개만 표시(비전 마법사·전쟁기계·펜타킬·신동·학살자). 나머지 Set 19 특성의 공식 한국어 명칭은 미확인 → 영문 유지.

### 증강 (augments.json) — `preview`
- v0.1.0의 실버 예시 20개 → **330개 전체**(실버 84 · 골드 137 · 프리즘 109, 상징 49 · 특성 19 · 영웅 1).
- 설명은 Riot 원문(영문). **수치 비공개** → `numbers: null`.
- `categories`(경제/아이템/전투력/챔피언/체력/특성)와 `relatedTraits`는 설명 키워드 기반 **자동 분류(training-model)** 이며 공식 분류가 아님.
- 증강 등급 출현 확률은 비공개 → 시뮬레이터/연구실에서 사용자가 등급을 선택.

### 아이템 (items.json) — `carryover`
- 표준 조합표 36개 + 특수 3개(전략가의 왕관/망토/방패) + 재료 10개: **CommunityDragon live 16.22(Set 18)** 원본 `composition` 필드 그대로. 한국어 이름·설명은 `ko_kr` 원본.
- v0.1.0 아이템 목록과 비교: Runaan's Hurricane → 현재 같은 조합(곡궁+음전자 망토)은 **Kraken's Fury**, Statikk Shiv 자리 → **Void Staff**, Redemption 자리 → **Spirit Visage** (CDragon의 apiName은 옛 이름이지만 표시 이름이 바뀐 것을 확인).
- 상징 17개: Set 19 증강 원문에 "X Emblem"으로 등장하는 것만 수록(`preview`, 조합법 미공개). 그 외 특성의 상징은 만들지 않음.
- Set 19에서 아이템이 바뀌면 교체 필요.

### 상점 확률 · 풀 (shop-odds.json) — `carryover`
- **Set 18 patch 18.3 공개 값**(tft.ninja roll-odds, 2026-11-08 업데이트): Lv7 16/30/43/10/1, Lv8 15/20/32/30/3, Lv9 10/17/25/33/15, Lv10 5/10/20/40/25, Lv11 1/2/12/50/35 등. 모든 행 합계 100 검증.
- v0.1.0의 값(예: Lv7 19/30/35/15/1, Lv8 15/20/30/30/5, Lv11 1/5/14/40/40)은 출처를 확인할 수 없어 교체.
- 풀 크기(Set 18): 1코 30 · 2코 25 · 3코 18 · 4코 10 · 5코 9. **7코스트 풀/확률은 비공개 → null**, 시뮬레이터 상점에서 제외.
- 레벨 1 행은 원 표에 없어 레벨 2와 동일하다고 가정(표시).

### 게임 규칙 (game-rules.json) — `carryover`
| 규칙 | 값 | 교차 검증 |
|---|---|---|
| XP 필요량 | 2→3: 2, 3→4: 6, 4→5: 10, 5→6: 20, 6→7: 36, **7→8: 56**, 8→9: 68, 9→10: 68 | tft.ninja(18.2 기준 56) vs LoL 위키(60) **불일치** → 최신 출처 56 채택, 노트 표시 |
| XP 구매 / 패시브 | 4G = 4XP / 라운드당 2XP | 위키·tft.ninja 일치 |
| 기본 수입 | 1-2: 2, 1-3: 2, 1-4: 3, 2-1: 4, 이후 5 | 위키·tft.ninja 일치 |
| 이자 | 10G당 1, 최대 5 (패시브 수입 전 계산) | 일치 |
| 연승/연패 | 3-4: +1, 5: +2, 6+: +3 · PvP 승리 +1 | 일치 (v0.1.0의 2-3/4-5/6+ 구간은 수정) |
| 스테이지 피해 | 1:0, 2:2, 3:5, 4:8, 5:10, 6:12, 7+:17 + 생존 유닛 1당 1 | tft.ninja (patch 18.1) |
| 판매가 | 1성·1코스트 전액, 그 외 투자액 − 1 | 위키 패치 기록·tft.ninja 일치 |
| 증강 라운드 | 2-1, 3-2, 4-2 | tft.ninja augments overview |
| 보드/대기석 | 4×7 = 28칸, 대기석 9 | tft.ninja the-board |
| 회전초밥 라운드 수입·XP | **출처 불명확 → `unverified`, 둘 다 미지급으로 설정** | "계획 단계 시작 시 수입"(위키) · "무료 XP로 3-2에 5레벨"(tft.ninja) 문구와 일치하도록 설정 |

## 3. 사용한 출처

1. Riot Set 19 Dev Drop (2026-11-15) 전사본 — https://tft.ninja/sets/19/units , /traits , /augments
2. Set 19 일정 — https://tft.ninja/guides/news/set-19-release-date
3. CommunityDragon — https://raw.communitydragon.org/latest/cdragon/tft/en_us.json , ko_kr.json , pbe 버전
4. League of Legends Wiki — https://wiki.leagueoflegends.com/en-us/TFT:Gold , TFT:Experience
5. TFT Ninja 메커닉 가이드 — roll-odds, champion-pool, leveling, economy, player-damage-calculation, stages, star-levels, augments/overview, the-board, carousel, loot-orbs
6. 교차 확인용 — Blitz.gg Set 19 champions/traits/unlocks, Inven Global, esports.gg (검색 결과 요약)

나무위키는 이번 검증에서 Set 19 문서를 확인하지 못했습니다(접근 허용은 했으나 사용 가능한 Set 19 수치 문서 없음). Riot 공식 패치 노트(19.1/19.2)는 아직 발표 전입니다.

## 4. 대회 전 재검증 체크리스트

- [ ] PBE 반영 후: CommunityDragon PBE `en_us.json` 가져오기 → `TFTSet19` → 상태 `pbe`
- [ ] 19.1 패치 노트(12-01 전후 공개 예상): 상점 확률·XP·풀 크기 변경 여부 확인 → shop-odds/game-rules 수정, 상태 `live`
- [ ] 19.2 패치 노트(12-14 전후): 밸런스 변경 반영, 증강 수치 메모 갱신
- [ ] 회전초밥 라운드 수입/XP, Rock 단계 기준, 7코스트 등장 방식 실제 확인
- [ ] 한국어 클라이언트 명칭(특성·증강) 확인 후 `nameKo` 추가

## 5. PBE 반영 (2026-11-20) — 현재 데이터 `19.0-pbe.20261120`

- **사실 확인**: Set 19는 2026-11-17부터 PBE에 올라와 있다 (tft.ninja 2026-11-18 업데이트: "Set 19 has been on the PBE since Tuesday, November 17").
- **CommunityDragon 확인 결과**: `pbe` = 16.24.8403318, `latest` = 16.23.8406595. 두 채널 모두 `cdragon/tft/*.json`, `tftchampions.json`, `tfttraits.json`, `tftitems.json`에 **Set 19가 없다** (TFT 내보내기 파일 크기도 16.23과 동일). → 사용자 선호 출처인 CommunityDragon으로는 아직 갱신 불가.
- **사용한 출처**: Blitz.gg 공개 Set 19 페이지(`/tft/set19`, `/champions`, `/traits`, `/augments`)에 내장된 게임 데이터. 자체 메타데이터: `patch_type=pbe, patch=16.24, updated_at=2026-11-20 04:01 UTC`. 키가 게임 파일 apiName(`DA_Ahri19`, `DA_19_*`) 그대로라 PBE 클라이언트에서 추출한 값으로 판단. 스냅샷: `tools/sources/blitz_pbe_16.24_set19.json`, 변환기: `tools/update_from_blitz_pbe.py`.
- **새로 들어온 값**: 특성 단계별 수치, 챔피언 스탯(체력·공격력·공속·방어·마저·사거리)과 마나·스킬 수치, 증강 설명 내 수치와 등장 라운드(Riot RoundVariant), 해금 조건 수치(32명), 상징 조합법, Set 19 아이템 목록(완성 36 · 상징 22 · 유물 33 · 찬란한 37 · 지원 4).
- **Dev Drop 대비 변경**: 챔피언 94명 구성·코스트 동일. Rakan 특성 Boy Band → Boy Band/Choreographer, Gnar 역할 Attack Specialist → Hybrid Specialist. 증강 329 → 366(신규 38, 사라짐 4, 일반 모드 제외 16), 등급 변경 2개(Bundle o' Shrooms Gold→Silver, Tons of Stats! Prismatic→Gold).
- **제외/처리**: Hero 증강 전용 형태 7개(`*_HeroAugment_Override`)는 별도 챔피언이 아니라 기본 챔피언의 `heroVariant`로 저장. 구성원 없는 내부 특성 3개(Mystical Instrument, Rising Star, Superstar)는 제외.
- **그대로인 것**: 상점 확률·풀 크기·XP·경제 규칙(Set 18 carryover — 출처 없음). 한국어 이름은 기존 CDragon ko_kr 매칭 유지(챔피언 93, 아이템 47). Set 19 특성·증강의 공식 한국어 명칭은 여전히 미확인.
- **이전 데이터 백업**: `legacy/data_devdrop_2026-11-15/`.
- **다음 단계**: CommunityDragon이 TFTSet19를 내보내면 `python3 tools/update_from_cdragon.py`로 교차 검증. 19.1(12-02) 패치 노트로 상점 확률·경제 규칙 확인.

## 6. PBE 재갱신 + 메타 덱 (2026-11-23) — 데이터 `19.0-pbe.20261120-1644`

- **CommunityDragon 재확인**: `pbe` 16.24.8407700(11-20 22:47 내보내기)에도 Set 19 없음. 원시 게임 에셋 폴더(characters, traiticons, items)에도 Set 19 파일 없음.
- **PBE 게임 데이터 재수집**: Blitz.gg 공개 페이지 내장 데이터가 11-20 04:01 → **11-20 16:44 UTC** 빌드로 갱신됨. 스냅샷 `tools/sources/blitz_pbe_16.24_set19_20261120b.json`.
- **PBE → PBE 밸런스 변경 45건** (`patch-info.json` → `balanceChanges`, 대시보드 표시). 주요: Hyperpop·Ionic Spark·Heartsteel 7·K/DA 7 하향, Arcanist 6·Rock 7·Hitmaker·Illbeats·Juggernaut 상향, Rell 체력 1300→1400, Viego 공격력 60→55, 챔피언 스킬 수치 다수, 증강 Counting Stars·Dig on This 조정. 대소문자·문구만 바뀐 항목은 제외.
- **메타 덱**: tft.ninja PBE comps — 최근 1일 579.6k 판, 65개 조합(기본 표시 34), 집계 2026-11-23 01:45 UTC. 전체 기간(2.8M 판, 113개)과 비교값 포함. 스냅샷 `tools/sources/tftninja_pbe_comps_20261123.json`, 변환기 `tools/build_meta_comps.py`. 이 데이터는 **플레이 통계**이며 PBE(실험적 플레이) 특성상 라이브 메타와 다를 수 있음.
- **롤체지지(lolchess.gg)**: 네트워크 허용 후에도 CloudFront가 자동 요청을 403으로 차단 → 사이트 의도를 존중해 우회하지 않음. 유튜브 영상 내용은 자동 수집 대상이 아님.
- **게임 아트**: 챔피언 초상화 94·특성 아이콘 47(tft.ninja의 Set 19 이미지), 아이템 아이콘 127(CommunityDragon 게임 파일, 64px WebP 변환). Set 19 상징 18개는 해당 특성 아이콘으로 표시.

## 7. 1-1 조우자(Opening Encounter) 고증 + Set 19 규칙 표 (2026-11-23)

**결론: Set 19에는 1-1 회전초밥이 없다.** 1-1에서 조우자 1명이 무작위로 등장해 그 판 전체 규칙을 바꾸고, 각 플레이어는 시작 챔피언을 받는다.

| 근거 | 내용 |
|---|---|
| tftflow Set 19 회전초밥 표 ("Patch 19.1") | 회전초밥 표가 **Stage 2~7**만 있음 (Stage 1 없음). 크기 9/11/13명 확률, 챔피언·아이템 배열 확률 |
| tftflow Set 19 조우자 표 | **25종**, 확률 합 99.94%, "조우자 없음" 항목 없음 |
| 조우자 문구 | "Kobuko upgrades **your starting champion** to 2-star", "Gain another copy of **your starting champion**", "Start with a random 2-cost champion" → 시작 챔피언이 존재하며 기본은 1코스트로 추론 |
| PBE 게임 데이터(Blitz) | 해금 조건 "Reroll 4 times before **Stage 2 Carousel**" → 첫 회전초밥이 Stage 2 |
| Riot 18.1 패치 노트 | Opening Encounter 시스템(풀 변경)과 회전초밥 복귀 확인 (Set 18) |
| 위키·tft.ninja 일반 가이드 | 아직 "1-1 공유 드래프트"로 서술 → **구버전 설명**으로 판단 |

반박된 정보: 일부 사이트의 "Set 19에서 회전초밥 보상을 고를 수 없고 체력 6·골드 8을 준다"는 **증강 설명**("You cannot choose your Carousel rewards…")을 시스템 변경으로 오해한 것. "Favor" 역시 증강 이름(Caretaker's Favor)일 뿐 시스템이 아님.

**함께 갱신된 Set 19 규칙 (tftflow Set 19 표)**
- 스테이지 피해: 2 / **6** / **7** / 10 / 12 / 17, Stage 8+ **150** (이전 데이터는 Set 18의 2/5/8/10/12/17)
- XP: 7→8 **60** (이전 56은 Set 18 tft.ninja 값) · 1→2, 2→3 = 2 확인
- 증강 등급: 게임 시작 시 3라운드 등급 조합 하나를 가중치로 결정(18개 조합, 총 109). 첫 증강 골드 65.1% · 실버 25.7% · 프리즘 9.2%
- 상점 확률: Set 18과 동일, 레벨 1 = 1코스트 100% 확인 · 풀: 1코 30 / 2코 25 / 3코 18 / 4코 10 / 5코 9 / **7코 9**
- 조우자 표: Gold Subscription 스테이지별 골드 표, Beat Drop 보상 표(일반 82% / 고품질 18%)

**시뮬레이터 적용 범위**
- 자동 적용: 시작 챔피언(1/2/3코스트·2성), Prismatic Tour 밴드 1코스트 3명, 증강 등급 조우자 전부, Scouting Party, Cheaper Levels, 시작 지급(상징 3·재료 2·완성 1), Gold Subscription(표), Item Forge(3-3), Lucky Treasure(3-5), Gwen's Gifts(처음 2회 회전초밥 후), Beat Drop(체력 40, 표), Superstar(전투 2회마다), Star Attraction(4-6 전 배치 불가), Scuttle Party.
- 미공개라 훈련값/단순화: 시작 챔피언 선정 규칙(무작위 1코스트), Reroll Subscription 무료 횟수(2회), Lucky Treasure 상자 내용(무작위 찬란한 1), 모루(anvil)의 선택지(무작위 지급), Gwen의 가위·Item Forge의 재조합기(미구현), 회전초밥 "Normal" 배열의 코스트 구성, 기본 수입·이자·연속 보너스(Set 18 값).
- 스냅샷: `tools/sources/tftflow_set19_20261123.json` · 변환기: `tools/apply_tftflow_set19.py` · 데이터: `data/encounters.json`, `data/game-rules.json`, `data/shop-odds.json`.
- 롤체지지·Liquipedia: 자동 요청 차단(403) → 사용하지 않음.

## 8. 라이브 19.1c 반영 (2026-12-13) — 데이터 `19.1c-live.20261213-0831`

Set 19는 **2026-12-02 정식 출시**. PBE 데이터를 모두 라이브로 교체.

| 파일 | 상태 | 출처 · 확인 |
|---|---|---|
| champions / traits / items / augments | `live` | Blitz.gg 공개 페이지(https://blitz.gg/tft/comps) 내장 피드, 클라이언트 16.24, 피드 2026-12-13 08:31 UTC. PBE(11-20) 대비 161건 변경 → Riot 19.1 노트 12-08 항목(Illbeats·Ionic Spark·K/DA·Pentakill)과 수치 일치 확인 |
| game-rules | `live` (수입·이자·연속·판매가는 `carryover`) | Riot 19.1 패치 노트: 7→8 XP 56→60, 1단계 미니언 1재료 시작 제거, 2단계 2코스트·3단계 3코스트 회전초밥 제거, 4단계+ "More 5-costs" 감소, 허수아비 650, 해금 규칙 + tftflow Set 19 표 |
| shop-odds | `live` | tftflow 표 + Riot 노트("5코스트 초과 유닛도 전설 풀 9장") |
| encounters | `live` | tftflow 확률 + Riot 노트(신규 5종·복귀 3종·"조우자 없음" 삭제·Item Forge 조정) — 기존 25종 표와 일치 |
| tier-decks (신규) | `live-stats` | Blitz 티어덱(analyzed comps, 플래티넘+, WORLD): 43덱, 레벨별 보드 위치(행 0 = 최전방, 앱 보드와 같은 규칙), 유닛별 아이템 3개 조합, 증강, 회전초밥, 레벨업 타이밍 |
| meta-comps | `live-stats` | tft.ninja 19.1c (Silver+, 최근 3일 9.6M 보드, 116 조합) |

- 변신 형태 7종(Seraphine Rising Star/Superstar, Sona 밴드 5종)은 피드에서 기본 유닛과 같은 `code`를 공유 → `formOf`로 표시하고 상점 풀에서 제외.
- 롤체지지(lolchess.gg)는 자동 접근을 차단(CloudFront 403)해 사용하지 않음. CommunityDragon `latest`는 2026-12-13 기준 아직 Set 18 내보내기(갱신 지연) → 사용하지 않음.
- 갱신: `bash tools/refresh_all.sh` (19.2 출시 12-15 이후 실행).

## 9. 공식 한글 명칭·설명 (2026-12-14)
| 항목 | 출처 | 매칭 | 결과 |
|---|---|---|---|
| 챔피언·특성·아이템·증강 | Blitz.gg 한국어 페이지 내장 ko_kr 피드 (`utils.iesdev.com/.../set19/ko_kr/*`, 페이지에 포함된 것만 사용) | en_us 피드와 같은 apiKey | 101 / 49 / 145 / 367 전부 |
| 조우자 9종 | Riot 19.1 한국어 패치 노트 (`teamfighttactics.leagueoflegends.com/ko-kr/...patch-19-1/`) | 영문 노트와 같은 순서·항목 | 이름+설명 |
| 조우자 13종(이름)·16종(설명) | CommunityDragon `latest/game/ko_kr/data/menu/en_us/tft.stringtable.json` (16.24) | en_us 문자열 표와 같은 키 (`tft_portals_*_desc` 등 기본 설명) | 이름 13 · 설명 16 (v2.5.1) |
| 조우자 3종 | 공식 표기 미확인 | 유사 공식 표기("해킹: 새로고침 정기 구독" 등)에서 추정 | `nameKoSource`에 "추정" |

- 특성 일부는 ko_kr 피드 자체가 영문(예: 컨트리 효과 문구, K/DA·True Damage·Ionic Spark·HEARTSTEEL·EDM·R&B 이름) — 게임 클라이언트 표기 그대로 둠.
- 나무위키는 자동 접근 차단(403)이라 사용하지 않음. CommunityDragon `cdragon/tft/ko_kr.json`에는 아직 Set 19가 없음.


## 8. 19.2 라이브 패치 검증 (2026-12-20)

### 출처와 범위
- Riot 공식 패치 노트: 2026-12-15 게시, 2026-12-18 중간 패치 포함.
- 챔피언·특성·아이템·증강의 베이스 데이터: Blitz 공개 페이지에 내장된 19.1d 게임 데이터(2026-12-13), 이후 공식 19.2 변경 항목을 개별 덮어쓰기.
- 메타 티어덱 및 랭크 통계는 원본 스냅샷이 19.1d/19.1c라 19.2로 간주하지 않습니다.
- 파일 목록: 챔피언 101, 특성 49, 아이템 145, 증강 368.

### 반영한 대표 변경
- 특성: Arcanist 6, Classical 4/6, Heartsteel 7, Hitmaker 4, Illbeats 골드, Jazz 4, True Damage B면.
- 챔피언: Lillia, Neeko, Varus, Ziggs, Ashe, Camille, Gragas, Jax, Renata, Seraphine, Tristana, Briar, Ekko, Evelynn, K'Sante, Aurora, Graves, Jinx, Kayle, Thresh, Yuumi, Akali(K/DA), Aphelios, Dr. Mundo, Nunu, Smeech, Twisted Fate 및 3성 고코스트 일부 수치.
- 아이템: Adaptive Helm 계열, Dragon's Claw, Nashor's Tooth, Steadfast Heart, Blighting Jewel, Forbidden Idol, Lich Bane, Rapid Firecannon, Seeker's Armguard, Randuin's Omen, Indomitable 툴팁.
- 증강: 신규 Hundred Percent Chance Of Slay, Star Power 비활성화, 상호 배타 및 등장 제한, 주요 수치 조정, Crest/Crown 지급 내용 변경, Supercombobulator 이름 변경.
- 조우자: Superstar 3전투마다 지급(모든 전투 포함), Gold Subscription 매 스테이지 지급.

### 구현 상태와 제한
- 전투/운영 코드에 반영: Superstar 주기, 증강 비활성/상호 배타/체력 제한, Pain into Passion 보상 시점, Crest/Crown 보드 오버플로, Makeshift Armor 비챔피언 아군 적용, 주요 아이템·특성 수치 및 Hundred Percent Chance Of Slay.
- 프리즘 퀘스트 일부 수치는 JSON에 기록했지만, True Damage 퀘스트 완료 조건/보상 패턴, Ionic Spark 웨이브 진행·사인 수집, Pentakill 퀘스트 처치 누적은 전체 전투 흐름으로 구현하지 않았습니다. True Damage 퀘스트 완료 후 B면 블링 소모 면제도 진행 상태가 자동 추적되지 않습니다.
- Twisted Fate의 5장 cashout 및 일부 3성 챔피언 보조 효과도 게임 전체와 동일한 세부 시뮬레이션을 보장하지 않습니다.
- 브라우저에서 실제 매치를 끝까지 플레이하는 수동 검증은 아직 하지 않았습니다. 정적 문법·데이터 일관성 검사는 별도 수행합니다.


### 19.2 후속 검증 수정
- 2026-12-20 확인: Ekko 되감기 스크립트가 데이터 설명(35%)과 다르게 30%를 사용하던 부분을 35%로 맞췄습니다. 운영 시뮬레이터와 단일 HTML 실행본에 같은 수정이 들어갑니다.
