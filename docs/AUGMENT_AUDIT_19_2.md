# Set 19.2 증강 전수 점검

기준 데이터: `data/augments.json` (19.2 live data, 2026-12-21)
릴리스: TFT Lab 2.44.0

## 점검 결과

- 증강 데이터: 368개
- 활성 증강: 367개
- 비활성 증강: 1개 (`star-power`)
- 파서 전수 실행: 활성 367개 모두 예외 없이 처리
- 파서가 식별한 효과 조각: 일회성 지급 445개, 조건부 발동 78개, 전투 버프 65개
- 파서가 문장 일부를 처리하지 못한 증강: 101개 (미해석 문장 121개)
- 파서 결과에 효과가 전혀 없는 증강: 31개. 이 중 `cursed-crown`은 `js/sim.js`의 직접 처리 로직이 있어 별도 취급하며, 나머지 30개는 미구현으로 분류한다.

위 숫자는 파서 출력의 정적 감사 수치다. 각각의 효과가 브라우저 게임 플레이에서 모두 정상 발동했다는 뜻은 아니다. 미해석 문장이 남은 101개 역시 증강 전체가 무효라는 뜻은 아니며, 일부 부가 조건·보상만 미지원일 수 있다.

## 이번 수정 범위

- 팀 전체 능력치 문구의 `gain` / `gains` 처리 누락 수정
- 조건부 전투 능력치: 배치 행, 비용, 특성, 아이템 보유, 공유 특성, 전방 유닛 수, 동일 챔피언 복수 배치 등
- 추가 능력치: 치명타 피해, 마나, 마나 재생, 정밀도 플래그
- 발동 경로: 플레이어 전투, 승리·패배, 라운드/스테이지 시작, 레벨 업, 3성 완성, 아이템 조합, 상점 새로고침
- 개별 효과 연결: 미래 지향, 세 걸음 앞서기, 시간 건너뛰기, 제작의 달인, 복제, 거대한 힘과 강인함, 더 드롭, 밴드 전쟁, 도전자의 은총, 부식, 치유 구슬, 주사위/동전 보상, 투자, 프리즘 티켓, 자본 이득, 기묘한 듀엣, 광기 과학, 아케인 빅터-y, 좋은 건 뭐든, 영혼 각성, 더블 트러블, 기다림의 보상.
- 기존 저주받은 왕관: 팀 슬롯 +2 및 플레이어 전투 패배 피해 2배 로직 유지.

## 파서 출력이 비어 있는 미지원 항목

아래 목록은 현재 `TL.augGrant.parse()`가 보상·발동·버프·플래그를 만들지 않는 항목이다. `cursed-crown`은 이 목록에 포함되지만, 시뮬레이터 쪽에 별도 ID 처리 코드가 존재한다.

| 증강 ID | 이름 | 남은 작업 유형 |
|---|---|---|
| `bundle-o-shrooms-gold` | Bundle o' Shrooms | 버섯별 무작위 보상 및 대형 버섯 |
| `cheat-code` | Cheat Code | 행동 순서 입력 및 최초 보상 |
| `dummify` | Dummify | 보드/대기석 교체, 더미 생성 및 성장 |
| `electrocharge` | Electrocharge | 피격 누적 및 주변 마법 피해 |
| `slice-of-life` | Slice of Life | 스테이지별 2회 챔피언 지급 |
| `slightly-magic-roll` | Slightly Magic Roll | 주사위 결과별 보상표 |
| `stats-on-stats` | Stats On Stats | 스테이지 간 능력치 소모품 지급 |
| `the-tower` | The Tower | 거대 더미 생성 및 주기적 광역 피해 |
| `aim-high` | Aim High | 해금 5코스트 구매 감지 및 추천 아이템 지급 |
| `armor-stand` | Armor Stand | 도둑의 장갑 탱커 더미 생성 |
| `bundle-o-shrooms-ii` | Bundle o' Shrooms II | 버섯별 무작위 보상 및 대형 버섯 |
| `cheat-code-ii` | Cheat Code II | 행동 순서 입력 및 최초 보상 |
| `electrocharge-ii` | Electrocharge II | 피격 누적 및 주변 마법 피해 |
| `it-s-me-baby` | It's Me, Baby | 챔피언십 헥스와 처치 보상 |
| `magic-roll` | Magic Roll | 3개 주사위 합계별 보상표 |
| `no-scout-no-pivot` | NO SCOUT NO PIVOT | 전투 참가 유닛 잠금 및 영구 누적 버프 |
| `sacrificial-dummy` | Sacrificial Dummy | 피해 전가 더미 생성 |
| `pilfer` | Pilfer | 마지막 처치 챔피언 추적 및 반복 지급 |
| `pi-ata` | Piñata | 아이템 장착 더미와 피해 기반 골드 |
| `solo-leveling` | Solo Leveling | 1인 필드 제한, 강화 및 처치 XP |
| `stats-on-stats-ii` | Stats On Stats II | 스테이지 간 능력치 소모품 지급 |
| `pyramid-scheme` | Pyramid Scheme | 플레이어 간 골드 이전 및 그룹 상태 |
| `booster-box` | Booster Box | 스테이지별 챔피언 팩 및 홀로그래픽 보장 |
| `call-to-chaos` | Call To Chaos | 무작위 복합 보상표 |
| `cheat-code-iii` | Cheat Code III | 행동 순서 입력 및 최초 보상 |
| `cursed-crown` | Cursed Crown | 파서 비어 있음; 별도 시뮬레이터 처리 존재 |
| `expected-unexpectedness` | Expected Unexpectedness | 주사위 합계별 복합 보상 |
| `family-heirlooms` | Family Heirlooms | 완성 아이템 교환 감지 및 방사형 승급 |
| `the-golden-egg` | The Golden Egg | 부화 카운터 및 승리 시 타이머 단축 |
| `luxury-subscription` | Luxury Subscription | 챔피언·골드 묶음의 반복 지급 |
| `pandora-s-box` | Supercombobulator | 챔피언 변환, 재조합, 추가 증강·아이템 지급 |

## 부분 구현 항목

101개 증강의 설명 중 일부 문장은 여전히 파서의 미지원 목록에 남아 있다. 대표 유형은 추가 정밀도 보너스, 매니저 헥스 추가 규칙, 프리즘 퀘스트 진행도, 보상 구슬에서 추가 모루가 나오는 조건, 버섯 보너스, 더미 세부 규칙 등이다. 해당 증강은 이미 인식한 기본 보상과 미지원 부가 효과를 분리해서 확인해야 한다.

## 테스트 상태

`tests/data_check.js`에 다음 검사를 추가했다.

- 활성 증강 367개 파서 전수 실행
- 주요 증강의 인식 결과 및 미해석 문장 검사
- Arcane Viktor-y의 전투 중 기절 이벤트 검사
- Good For Something의 아이템 없는 아군 사망 보상 집계 검사

현재 이 환경에서는 Playwright 브라우저 테스트를 실제 실행하지 않았다. JavaScript 구문 검사와 데이터 파서 전수 실행은 별도로 진행하며, 브라우저 테스트는 CI 실행 결과를 확인해야 한다.
