#!/usr/bin/env node
// 전처리 검증 (담당: 서종혁)
// closet-server의 실제 preprocess(src/sync/index.ts)를 그대로 불러와, 가짜 연구실 데이터의 정답(expected)과 한 줄씩 비교한다.
// 서비스 코드는 closet-server에만 둔다는 레포 규칙대로 여기에는 복사하지 않는다. (Node 24는 .ts를 바로 불러올 수 있다)
//
// 사용: node data/scripts/verify_preprocess.mjs [--server ../closet-server] [--data data/results/lab_readings_sample.json] [--out data/results/preprocess_check.md]
// 결과: 모두 맞으면 0, 하나라도 다르면 1로 끝난다.

import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const { values: args } = parseArgs({
  options: {
    server: { type: "string", default: "../closet-server" },
    data: { type: "string", default: "data/results/lab_readings_sample.json" },
    out: { type: "string", default: "data/results/preprocess_check.md" },
  },
});

const modulePath = resolve(args.server, "src/sync/index.ts");
const { preprocess } = await import(pathToFileURL(modulePath).href);
if (typeof preprocess !== "function") throw new Error(`${modulePath}에 preprocess가 없습니다`);

const sample = JSON.parse(readFileSync(args.data, "utf8"));
const rows = sample.readings;
const { readings: kept, dropped } = preprocess(rows, new Date(sample.now));

// 1) 줄마다: 남아야 할 줄이 남았는지, 버려야 할 줄이 버려졌는지
const keptSet = new Set(kept);
const rowMismatches = rows.filter((r) => (r.expected === "keep") !== keptSet.has(r));

// 2) 사유별 건수: 정답 집계와 preprocess의 dropped가 같은지
const REASONS = ["zero", "out_of_range", "stale", "duplicate"];
const expectedCount = (k) => rows.filter((r) => r.expected === k).length;
const countRows = [
  { reason: "keep (남음)", expected: expectedCount("keep"), actual: kept.length },
  ...REASONS.map((k) => ({ reason: k, expected: expectedCount(k), actual: dropped[k] })),
];
const countMismatches = countRows.filter((c) => c.expected !== c.actual);
const ok = rowMismatches.length === 0 && countMismatches.length === 0;

// 3) 결과 표 (발표·PR에 그대로 붙일 수 있게)
const mark = (b) => (b ? "✅" : "❌");
const lines = [
  "# 연구실 데이터 전처리 검증 결과",
  "",
  `- 데이터: \`${args.data}\` (${rows.length}건, seed ${sample.seed}, 기준 시각 ${sample.now})`,
  `- 검증 대상: closet-server \`src/sync/index.ts\`의 \`preprocess\``,
  `- 결과: ${ok ? "✅ 모두 일치" : "❌ 불일치 있음"}`,
  "",
  "## 사유별 건수",
  "",
  "| 항목 | 정답 | 전처리 결과 | 일치 |",
  "|---|---|---|---|",
  ...countRows.map((c) => `| ${c.reason} | ${c.expected} | ${c.actual} | ${mark(c.expected === c.actual)} |`),
  "",
  "## 경계값·예외 사례 (정상 34건 제외)",
  "",
  "| 사례 | 센서 | 기온(℃) | eCO2 | 측정 시각 | 정답 | 결과 |",
  "|---|---|---|---|---|---|---|",
  ...rows
    .filter((r) => r.case !== "정상")
    .map(
      (r) =>
        `| ${r.case} | ${r.sensorId} | ${r.temperatureC} | ${r.eco2Ppm ?? "null"} | ${r.measuredAt} | ${r.expected} | ${mark((r.expected === "keep") === keptSet.has(r))} |`,
    ),
  "",
];
writeFileSync(args.out, lines.join("\n"));

console.log(`${ok ? "OK" : "FAIL"}: ${rows.length}건 중 남음 ${kept.length}, 버림`, dropped);
for (const r of rowMismatches) console.log(`  ❌ 줄 불일치: ${r.case} (${r.sensorId}, 정답 ${r.expected})`);
for (const c of countMismatches) console.log(`  ❌ 건수 불일치: ${c.reason} 정답 ${c.expected} / 결과 ${c.actual}`);
console.log(`결과 표: ${args.out}`);
process.exit(ok ? 0 : 1);
