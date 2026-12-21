# Set 19.2 데이터 검증 보고서

- 최종 확인일: **2026-12-21**
- 앱 버전: **2.21.0**
- 데이터 버전: `19.2-live.20261221`
- 적용 범위: Riot TFT 19.2 공식 패치(2026-12-15) 및 12월 18일 중간 조정의 주요 변경값
- 검증 원칙: 공식 노트의 값은 반영하고, 게임 엔진에서 재현되지 않거나 원문 형식과 맞지 않는 값은 완전 구현으로 간주하지 않는다.

## 1. 패치 현황

Riot 19.2 공식 패치 노트와 12월 18일 중간 조정 내용을 기준으로 챔피언·특성·아이템·증강 데이터를 갱신했다. 파일 상태는 `partial-live`로 표시한다. 이는 19.2 패치 기준의 주요 데이터 변경을 반영했지만, 모든 특수 효과·보상·전투 판정을 실제 게임과 동일하게 재현했다는 뜻은 아니다.

## 2. 데이터별 상태

| 데이터 | 현재 기준 | 상태 / 한계 |
|---|---|---|
| 챔피언 | 19.2 | 공식 노트의 주요 기본 능력치·스킬 변경 반영. 일부 4성/5성/특수 등급 수치와 비정형 툴팁은 notes로 표시하며 엔진 검증이 남아 있음 |
| 특성 | 19.2 | Arcanist, Classical, Heartsteel, Hitmaker, Jazz, True Damage, Disco 등 변경 반영. Illbeats 보상과 Ionic Spark의 전투 중 성장 등은 모델/추가 구현 검증 필요 |
| 아이템·유물 | 19.2 | Adaptive Helm·찬란한 Adaptive Helm, Dragon's Claw, Nashor's Tooth, Steadfast Heart, Blighting Jewel, Forbidden Idol, Lich Bane, Rapid Firecannon, Seeker's Armguard 변경 반영 |
| 증강 | 19.2 | 신규 Hundred Percent Chance Of Slay 추가. Star Power는 일시 비활성화. 퀘스트·증강 수치 변경 반영. Crest/Crown 보상은 대기석이 가득 차면 보드로 지급. 그 밖의 모든 특수 지급·상호 배타 규칙이 전투 엔진에서 완전히 구현된 것은 아님 |
| 조우자 | 19.2 | Gold Subscription은 매 스테이지 지급, Superstar는 모든 유형의 전투를 합산해 3전투마다 시작 챔피언 지급 |
| 상점 확률 | 19.1d 유지 | 19.2 노트에서 확률 변경을 확인하지 못해 이전 검증값을 유지. `carryover` |
| 경제 규칙 | 19.2 부분 교차 검증 | 연승/연패 보너스는 2~4회 +1G, 5회 +2G, 6회 이상 +3G. 기본 수입·이자·판매가는 이전 세트 값 일부 유지 |
| 티어덱 | 19.1d 수집본 | 이전 패치 통계. 현재 19.2 티어 통계로 해석하면 안 됨 |
| 통계 덱 | 19.1c 수집본 | 이전 패치 통계. 현재 19.2 메타 통계로 해석하면 안 됨 |

## 3. 주요 적용 변경

### 챔피언
- Annie: 보호막 325/375/525에서 300/350/475로 하향(12월 18일 중간 조정).
- Lillia 회복량, Neeko 피해량, Varus 마나, Ziggs 기본 공격 추가 피해 조정.
- Camille, Gragas, Jax, Renata Glasc, Seraphine, Tristana 등 공식 19.2 변경값 반영.
- Briar, Ekko, Evelynn, K'Sante, Ashe, Aurora, Graves, Jinx, Kayle, Thresh, Yuumi(디스크 피해·붕괴 비율), Akali(K/DA), Aphelios, Dr. Mundo, Nunu & Willump, Smeech, Twisted Fate 등 변경 반영.
- Garen, Leona, Shyvana, Thresh, Yorick, Zac, Aphelios, Nidalee, Pyke, Vi, Vladimir 등 특정 3성 구간의 수치 변경을 반영하거나 별도 확인 메모로 남김.

### 특성
- Arcanist 6단계: 팀 주문력 35%, 비전 마법사 80%.
- Classical 4단계 회복 8%, 6단계 피해 증폭 38%.
- Heartsteel 7단계 추가 효과 140%.
- Hitmaker 4단계 거물 공격력 45%.
- Jazz 4단계: 재즈 챔피언이 재즈 보너스를 50% 더 획득.
- True Damage B-Side 패배 보상 및 승리 시 블링 손실 변경.
- Disco 발동 기준을 6회에서 5회로 변경.

### 아이템·증강
- Adaptive Helm 역할 보너스 방어력/마법 저항력 35, Dragon's Claw 최대 체력 9% 등 패치 노트 변경 반영.
- Hundred Percent Chance Of Slay를 추가하고 Star Power를 일시 비활성화.
- K/DA 프리즘 퀘스트 재굴림 수, Bite Marks, Axe Crescendo, Dummify, Makeshift Armor, Small Squad 등 주요 증강 변경 반영.

## 4. 알려진 한계

1. `partial-live` 상태는 주요 데이터 변경을 반영했다는 뜻이며, 모든 챔피언·특성·증강·아이템의 실제 전투 동작이 완전 복제됐다는 뜻은 아니다.
2. 상점 확률 데이터는 19.1d 기준을 유지한다. 19.2에서 변경이 없음을 별도 데이터 파일/게임 빌드로 재검증한 것은 아니다.
3. 기본 수입·이자·판매가 등 일부 경제 값은 출처가 확인되지 않아 이전 값(carryover)을 유지한다.
4. 티어덱 및 통계 덱은 이전 패치에서 수집한 데이터다. 19.2 추천 순위나 19.2 실시간 메타로 표시하지 않는다.
5. 19.2 이후 새로운 핫픽스가 나오면 해당 핫픽스의 공식 노트를 다시 확인해야 한다.

## 5. 출처

- Riot Games, Teamfight Tactics Patch 19.2 (2026-12-15): https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-19-2/
- TFT Ninja, Set 19 Patch 19.2 update: https://tft.ninja/patch-notes/19-2
- TFT Flow, Set 19 encounter/augment reference: https://tftflow.com/tables/set19
- TFTIQ, Set 19 economy table: https://www.tftiq.com/en/tables/gold-income
