# data/scripts (담당: 서종혁)

Node 24만 있으면 된다(설치할 패키지 없음). closet-project 폴더에서 실행한다.

| 스크립트 | 하는 일 |
|---|---|
| `gen_lab_readings.mjs` | 가짜 연구실 데이터 생성. 센서 34곳 정상값 + 전처리에서 걸러야 할 값(0값·범위 밖·오래된 값·중복)과 경계값. 줄마다 정답(`expected`)이 붙는다 |
| `verify_preprocess.mjs` | closet-server의 실제 `preprocess`(`src/sync/index.ts`)를 불러와 정답과 한 줄씩 비교하고, 결과 표를 `data/results/preprocess_check.md`에 쓴다 |
| `band_rationale.mjs` | closet-server의 실제 추천 함수와 `clothes.json`을 불러와 체감 기온 구간의 근거 표·그림(`band_rationale.md`, `band_offset_map.svg`)과 AC-02 확인표(`ac02_check.md`)를 `data/results`에 쓴다 |

```bash
# closet-server가 옆 폴더(../closet-server)에 클론되어 있어야 한다
node data/scripts/gen_lab_readings.mjs      # → data/results/lab_readings_sample.json
node data/scripts/verify_preprocess.mjs     # → data/results/preprocess_check.md, 불일치가 있으면 종료 코드 1
node data/scripts/band_rationale.mjs        # → data/results/band_rationale.md 등 3개, AC-02 불일치가 있으면 종료 코드 1
```

- 같은 `--seed`·`--now`면 항상 같은 데이터가 나온다. 기본값은 `--seed 3 --now 2026-12-05T00:30:00Z`
- 서버 위치가 다르면 `--server <closet-server 경로>`
- 센서 ID `S1`~`S34`는 가짜이며 실제 센서 배치와 무관하다
- 연구실 기온은 정수로 오므로(설계 3.6) 정상값 기온도 정수로 만든다
