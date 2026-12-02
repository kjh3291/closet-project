#!/usr/bin/env node
// 가짜 연구실 데이터 생성기 (담당: 서종혁)
// 연구실 서버가 막혀 있거나 형식이 아직 없을 때, 전처리(closet-server src/sync preprocess) 검증과 시연에 쓴다.
//
// 만드는 것: 센서 34곳의 정상값 + 설계 3.6 전처리에서 걸러야 할 값(0값·범위 밖·오래된 값·중복)과 경계값.
// 각 줄의 expected 는 "그 값을 만든 의도"로 붙인 정답이다(전처리 규칙을 다시 구현해서 계산하지 않는다).
// 같은 --seed·--now 로 돌리면 항상 같은 파일이 나온다.
//
// 사용: node data/scripts/gen_lab_readings.mjs [--now 2026-12-05T00:30:00Z] [--seed 3] [--out data/results/lab_readings_sample.json]

import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";

const { values: args } = parseArgs({
  options: {
    now: { type: "string", default: "2026-12-05T00:30:00Z" },
    seed: { type: "string", default: "3" },
    out: { type: "string", default: "data/results/lab_readings_sample.json" },
  },
});

const NOW = new Date(args.now);
if (Number.isNaN(NOW.getTime())) throw new Error(`--now 시각을 읽을 수 없습니다: ${args.now}`);
const SEED = Number(args.seed);
if (!Number.isInteger(SEED)) throw new Error(`--seed는 정수여야 합니다: ${args.seed}`);

/** 시드 고정 난수 (mulberry32) */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = rng(SEED);
const randInt = (min, max) => min + Math.floor(rand() * (max - min + 1));

/** NOW 기준 상대 시각 (초 단위) → ISO 8601 UTC */
const at = (secondsFromNow) => new Date(NOW.getTime() + secondsFromNow * 1000).toISOString().replace(".000Z", "Z");
/** 같은 순간을 한국 시간 표기(+09:00)로 */
const atKst = (secondsFromNow) => {
  const kst = new Date(NOW.getTime() + secondsFromNow * 1000 + 9 * 3600 * 1000);
  return kst.toISOString().replace(".000Z", "+09:00");
};

const rows = [];
const add = (expected, caseName, sensorId, temperatureC, eco2Ppm, measuredAt) =>
  rows.push({ case: caseName, expected, sensorId, temperatureC, eco2Ppm, measuredAt });

// ① 정상값: 센서 34곳 각 1건. 연구실 기온은 정수(소수점 이하 버림)로 온다 (설계 3.6)
//    측정 시각은 최근 0~9분 안의 정각 분. 아래 경계값들은 초 단위를 달리 줘서 우연한 중복을 피한다
const SENSORS = Array.from({ length: 34 }, (_, i) => `S${i + 1}`);
const normalTimes = new Map();
for (const id of SENSORS) {
  const sec = -60 * randInt(0, 9);
  normalTimes.set(id, sec);
  add("keep", "정상", id, randInt(-6, 8), randInt(420, 950), at(sec));
}

// ② 남아야 하는 경계값
add("keep", "정확히 1시간 전 (경계 포함)", "S1", 1, 500, at(-3600));
add("keep", "기온 -30℃ (하한 포함)", "S2", -30, 480, at(-61));
add("keep", "기온 50℃ (상한 포함)", "S3", 50, 480, at(-62));
add("keep", "기온만 0℃ (실제 기온)", "S4", 0, 450, at(-63));
add("keep", "eCO2 없음 + 기온 0℃ (실패인지 알 수 없음)", "S5", 0, null, at(-64));
add("keep", "eCO2만 0", "S6", 3, 0, at(-65));
add("keep", "정확히 1분 미래 (허용 경계)", "S7", 2, 510, at(60));

// ③ 0값: 기온과 eCO2가 모두 0 (센서 읽기 실패)
add("zero", "기온 0 + eCO2 0", "S8", 0, 0, at(-66));
add("zero", "기온 0 + eCO2 0 (다른 센서)", "S9", 0, 0, at(-67));

// ④ 범위 밖: -30.00~50.00℃ 밖
add("out_of_range", "기온 -31℃", "S10", -31, 500, at(-68));
add("out_of_range", "기온 51℃", "S11", 51, 500, at(-69));
add("out_of_range", "기온 85℃ (센서 이상)", "S12", 85, 500, at(-70));

// ⑤ 오래된 값: 1시간 초과, 1분 넘게 미래, 읽을 수 없는 시각
add("stale", "1시간 1초 전", "S13", 2, 500, at(-3601));
add("stale", "3시간 전", "S14", 1, 500, at(-3 * 3600));
add("stale", "2분 미래 (기기 시계 오류)", "S15", 2, 500, at(120));
add("stale", "읽을 수 없는 시각", "S16", 2, 500, "어제 오후");

// ⑥ 사유가 겹칠 때: 0값 → 범위 밖 → 오래된 값 → 중복 순서로 한 사유만
add("zero", "0값이면서 오래됨 → 0값으로 셈", "S17", 0, 0, at(-2 * 3600));
add("out_of_range", "범위 밖이면서 오래됨 → 범위 밖으로 셈", "S18", -40, 500, at(-2 * 3600));

// ⑦ 중복: 같은 센서·같은 측정 시각. 앞의 정상값이 먼저 들어가 있으므로 뒤에 오는 것은 버린다
const dupA = "S20";
add("duplicate", "정상값과 같은 센서·같은 시각 (값만 다름)", dupA, 4, 700, at(normalTimes.get(dupA)));
const dupB = "S21";
add("duplicate", "같은 순간을 +09:00 표기로", dupB, 4, 700, atKst(normalTimes.get(dupB)));
add("keep", "같은 센서, 다른 시각 (중복 아님)", "S22", 3, 640, at(normalTimes.get("S22") - 30));

const summary = rows.reduce((acc, r) => ({ ...acc, [r.expected]: (acc[r.expected] ?? 0) + 1 }), {});
const out = {
  _comment: "가짜 연구실 데이터 (gen_lab_readings.mjs로 생성). expected는 만든 의도로 붙인 정답이며, 센서 ID S1~S34는 실제 센서 배치와 무관하다.",
  now: NOW.toISOString(),
  seed: SEED,
  expected_summary: summary,
  readings: rows,
};
writeFileSync(args.out, JSON.stringify(out, null, 2) + "\n");
console.log(`${args.out}: ${rows.length}건`, summary);
