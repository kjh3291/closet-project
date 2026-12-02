#!/usr/bin/env node
// 체감 기온 구간(B1~B6) 근거 분석 (담당: 서종혁)
// closet-server의 실제 추천 함수(src/recommend/index.ts)와 의복 목록(data/clothes.json)을 그대로 불러와 계산한다.
// 서비스 코드는 closet-server에만 둔다는 레포 규칙대로 여기에는 복사하지 않는다. (Node 24는 .ts를 바로 불러올 수 있다)
//
//   1) 구간별 추천 의복 표 — 구간이 한 칸 바뀌면 실제로 옷이 바뀌는지
//   2) 개인 보정(BMI·피드백·맞춤 요청)이 구간을 얼마나 바꾸는지 — 표와 그림(SVG)
//   3) AC-02 확인표 — 설계 문서의 기대값과 실제 함수 결과 비교
//
// 사용: node data/scripts/band_rationale.mjs [--server ../closet-server] [--out-dir data/results]
// 결과: AC-02 확인이 모두 맞으면 0, 하나라도 다르면 1로 끝난다.

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const { values: args } = parseArgs({
  options: {
    server: { type: "string", default: "../closet-server" },
    "out-dir": { type: "string", default: "data/results" },
  },
});
const outDir = args["out-dir"];

const modulePath = resolve(args.server, "src/recommend/index.ts");
const { feelTemp, bandOf, recommend } = await import(pathToFileURL(modulePath).href);
for (const [name, fn] of Object.entries({ feelTemp, bandOf, recommend })) {
  if (typeof fn !== "function") throw new Error(`${modulePath}에 ${name}가 없습니다`);
}
const clothes = JSON.parse(readFileSync(resolve(args.server, "data/clothes.json"), "utf8")).items;

/** 결과가 어느 closet-server 코드 기준인지 남긴다 (git이 없으면 알 수 없음) */
function serverVersion() {
  try {
    const git = (...a) =>
      execFileSync("git", ["-C", args.server, ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    return `${git("rev-parse", "--abbrev-ref", "HEAD")}@${git("rev-parse", "--short", "HEAD")}`;
  } catch {
    return "알 수 없음";
  }
}

// ---------------------------------------------------------------- 공통
const BANDS = ["B1", "B2", "B3", "B4", "B5", "B6"];
const BAND_RANGE = {
  B1: "-5℃ 미만",
  B2: "-5℃ 이상 0℃ 미만",
  B3: "0℃ 이상 5℃ 미만",
  B4: "5℃ 이상 10℃ 미만",
  B5: "10℃ 이상 15℃ 미만",
  B6: "15℃ 이상",
};
const BAND_SHORT = { B1: "-5℃ 미만", B2: "-5~0℃", B3: "0~5℃", B4: "5~10℃", B5: "10~15℃", B6: "15℃ 이상" };
const BAND_LO = { B1: -Infinity, B2: -5, B3: 0, B4: 5, B5: 10, B6: 15 };
const BAND_HI = { B1: -5, B2: 0, B3: 5, B4: 10, B5: 15, B6: Infinity };
const STYLES = ["MINIMAL", "CASUAL", "STREET", "SPORTY"];
const SLOT_KO = { OUTER: "아우터", TOP: "상의", BOTTOM: "하의", ACC: "소품" };

const bandIndex = (b) => BANDS.indexOf(b);
const steps = (from, to, step) => {
  const n = Math.round((to - from) / step);
  return Array.from({ length: n + 1 }, (_, i) => Math.round((from + i * step) * 100) / 100);
};
const fmt = (x) => (x > 0 ? `+${x.toFixed(1)}` : x.toFixed(1));
const nameOf = (item) => item.name ?? "없음";

// ---------------------------------------------------------------- 1) 구간별 추천 의복
const bandRows = BANDS.map((band) => {
  const byStyle = STYLES.map((s) => recommend({ band, styles: [s], clothes }).outfit[0]);
  const base = recommend({ band, styles: [], clothes });
  return { band, byStyle, base };
});
// 구간이 한 칸 바뀔 때 달라지는 부위 (기본 스타일 순서 기준)
const changedSlots = bandRows.map((row, i) =>
  i === 0 ? null : row.base.outfit.filter((it, k) => it.item_id !== bandRows[i - 1].base.outfit[k].item_id).map((it) => SLOT_KO[it.slot]),
);
// 구간마다 스타일 4종이 서로 다른 아우터를 받는지 (선호 스타일이 결과를 실제로 바꾸는지)
const styleDistinct = bandRows.every((r) => new Set(r.byStyle.map((o) => o.item_id)).size === STYLES.length);

// ---------------------------------------------------------------- 2) 개인 보정이 구간을 얼마나 바꾸나
// 설계 3.5: BMI -1/0/+1(시작 설정 전 null=0), 피드백 -3~+3(0.5 단위), 맞춤 요청 -1~+1(0.5 단위)
const BMI_VALUES = ["THIN", "NORMAL", "HEAVY", null];
const FEEDBACK_VALUES = steps(-3, 3, 0.5);
const REQUEST_VALUES = steps(-1, 1, 0.5);
const totals = new Set();
for (const bmiBand of BMI_VALUES)
  for (const feedbackOffsetC of FEEDBACK_VALUES)
    for (const requestOffsetC of REQUEST_VALUES) totals.add(feelTemp({ temperatureC: 0, bmiBand, feedbackOffsetC, requestOffsetC }).feelTempC);
const offsetTotals = [...totals].sort((a, b) => a - b);
const offsetMin = offsetTotals[0];
const offsetMax = offsetTotals.at(-1);

/** 센서 기온 t에 보정 합계 o를 더했을 때의 구간 (실제 feelTemp·bandOf 사용) */
const bandAt = (t, o) => bandOf(feelTemp({ temperatureC: t, bmiBand: null, feedbackOffsetC: o, requestOffsetC: 0 }).feelTempC);

// 센서 기온 -20~30℃를 0.01℃ 간격으로 훑어 가능한 모든 보정 합계에서 구간이 최대 몇 칸 움직이는지
const SCAN = steps(-20, 30, 0.01);
let maxShift = 0;
let maxShiftAt = null;
for (const t of SCAN) {
  const b0 = bandIndex(bandAt(t, 0));
  for (const o of offsetTotals) {
    const d = Math.abs(bandIndex(bandAt(t, o)) - b0);
    if (d > maxShift) [maxShift, maxShiftAt] = [d, { t, o }];
  }
}

// 보정 합계별로 구간이 바뀌는 센서 기온 비율 (구간 경계가 모두 있는 -5~15℃, 0.01℃ 간격)
const INNER = steps(-5, 14.99, 0.01);
const RATIO_OFFSETS = [-5, -3, -1, -0.5, 0.5, 1, 3, 5];
const ratioRows = RATIO_OFFSETS.map((o) => {
  const changed = INNER.filter((t) => bandAt(t, o) !== bandAt(t, 0)).length;
  return { o, ratio: changed / INNER.length };
});

// 같은 센서 기온, 다른 사람 (예시)
const PEOPLE = [
  { who: "보정 없음 (정상 BMI, 피드백·요청 없음)", bmiBand: "NORMAL", feedbackOffsetC: 0, requestOffsetC: 0 },
  { who: "저체중", bmiBand: "THIN", feedbackOffsetC: 0, requestOffsetC: 0 },
  { who: "과체중", bmiBand: "HEAVY", feedbackOffsetC: 0, requestOffsetC: 0 },
  { who: "추위를 많이 탐 (저체중, '추웠다' 6일, 추위 요청 2회)", bmiBand: "THIN", feedbackOffsetC: -3, requestOffsetC: -1 },
  { who: "더위를 많이 탐 (과체중, '더웠다' 6일, 더위 요청 2회)", bmiBand: "HEAVY", feedbackOffsetC: 3, requestOffsetC: 1 },
];
const EXAMPLE_TEMP = 3;
const exampleRows = PEOPLE.map((p) => {
  const { feelTempC, adjustments } = feelTemp({ temperatureC: EXAMPLE_TEMP, ...p });
  const band = bandOf(feelTempC);
  const outfit = recommend({ band, styles: [], clothes }).outfit;
  return { ...p, feelTempC, offset: adjustments.bmi_c + adjustments.feedback_c + adjustments.request_c, band, outfit };
});

// ---------------------------------------------------------------- 3) AC-02 확인
// 기대값은 설계 문서(2.5 AC-02, 3.5 구간표, 5.3 A4 예시)에서 그대로 옮겼다. 함수를 다시 구현해 계산하지 않는다.
const checks = [];
const check = (group, input, expected, actual) => checks.push({ group, input, expected: String(expected), actual: String(actual) });

check("AC-02 경계", "체감 4.50℃", "B3", bandOf(4.5));
check("AC-02 경계", "체감 5.00℃", "B4", bandOf(5));
for (const [x, b] of [
  [-5.01, "B1"], [-5, "B2"], [-0.01, "B2"], [0, "B3"], [4.99, "B3"],
  [9.99, "B4"], [10, "B5"], [14.99, "B5"], [15, "B6"],
]) check("구간 경계 (3.5)", `체감 ${x.toFixed(2)}℃`, b, bandOf(x));

// 같은 센서 기온 5.50℃, BMI 구간만 다를 때 — 체감 기온이 서로 달라야 한다 (AC-02 후반)
const bmiCase = { THIN: [4.5, "B3"], NORMAL: [5.5, "B4"], HEAVY: [6.5, "B4"] };
for (const [bmiBand, [ft, b]] of Object.entries(bmiCase)) {
  const r = feelTemp({ temperatureC: 5.5, bmiBand, feedbackOffsetC: 0, requestOffsetC: 0 });
  check("AC-02 BMI", `센서 5.50℃, ${bmiBand}`, `${ft.toFixed(2)}℃ ${b}`, `${r.feelTempC.toFixed(2)}℃ ${bandOf(r.feelTempC)}`);
}
const bmiFeels = Object.keys(bmiCase).map((bmiBand) => feelTemp({ temperatureC: 5.5, bmiBand, feedbackOffsetC: 0, requestOffsetC: 0 }).feelTempC);
check("AC-02 BMI", "세 BMI 구간의 체감 기온이 서로 다름", "3가지", `${new Set(bmiFeels).size}가지`);

// API 명세 A4 예시: 센서 3℃, 저체중, 피드백 -0.5 → 1.50℃ B3, 울 코트·기본 니트·슬랙스·회색 목도리
{
  const r = feelTemp({ temperatureC: 3, bmiBand: "THIN", feedbackOffsetC: -0.5, requestOffsetC: 0 });
  const band = bandOf(r.feelTempC);
  const rec = recommend({ band, styles: ["MINIMAL", "CASUAL"], clothes });
  check("A4 예시", "센서 3.00℃, THIN, 피드백 -0.5", "1.50℃ B3", `${r.feelTempC.toFixed(2)}℃ ${band}`);
  check(
    "A4 예시",
    "선호 [MINIMAL, CASUAL]의 추천 의복",
    "coat_wool_01, knit_basic_01, pants_slacks_01, scarf_gray_01",
    rec.outfit.map((o) => o.item_id).join(", "),
  );
}
const failed = checks.filter((c) => c.expected !== c.actual);
const ok = failed.length === 0;

// ---------------------------------------------------------------- 그림: 센서 기온 × 보정 합계 → 구간
// 색: 구간은 순서가 있는 한 가지 값이라 파란 단색 순서(추울수록 진함). 영역마다 이름을 직접 적어 색에만 기대지 않는다.
const BAND_FILL = { B1: "#0e3d7e", B2: "#1757ac", B3: "#2370cd", B4: "#338ced", B5: "#6aabf1", B6: "#9dc8f7" };
const BAND_INK = { B1: "#ffffff", B2: "#ffffff", B3: "#ffffff", B4: "#ffffff", B5: "#0b0b0b", B6: "#0b0b0b" };

function offsetMapSvg() {
  const W = 760, H = 470;
  const L = 64, R = 24, T = 112, B = 58;
  const pw = W - L - R, ph = H - T - B;
  const tMin = -12, tMax = 22, oMin = offsetMin, oMax = offsetMax;
  const x = (t) => L + ((t - tMin) / (tMax - tMin)) * pw;
  const y = (o) => T + ((oMax - o) / (oMax - oMin)) * ph;
  const f = (n) => n.toFixed(1);
  const out = [];
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="system-ui, -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', 'Segoe UI', sans-serif">`,
    `<title>개인 보정이 바꾸는 추천 구간</title>`,
    `<rect width="${W}" height="${H}" fill="#ffffff"/>`,
    `<text x="${L}" y="30" font-size="18" font-weight="600" fill="#191919">개인 보정이 바꾸는 추천 구간</text>`,
    `<text x="${L}" y="52" font-size="13" fill="#666666">체감 기온 = 센서 기온 + 보정 합계 (BMI ±1, 피드백 ±3, 맞춤 요청 ±1 → 최대 ±${offsetMax}℃ = 구간 폭 5℃)</text>`,
  );
  // 범례 (구간 이름과 체감 기온 범위)
  BANDS.forEach((b, i) => {
    const lx = L + i * 112;
    out.push(
      `<rect x="${lx}" y="68" width="12" height="12" rx="2" fill="${BAND_FILL[b]}"/>`,
      `<text x="${lx + 17}" y="78.5" font-size="12" fill="#666666"><tspan font-weight="600" fill="#191919">${b}</tspan> ${BAND_SHORT[b]}</text>`,
    );
  });
  out.push(`<clipPath id="plot"><rect x="${L}" y="${T}" width="${pw}" height="${ph}"/></clipPath>`, `<g clip-path="url(#plot)">`);
  for (const b of BANDS) {
    // 구간 b 영역: BAND_LO ≤ t + o < BAND_HI → 대각선 띠
    const lo = Number.isFinite(BAND_LO[b]) ? BAND_LO[b] : tMin - 20;
    const hi = Number.isFinite(BAND_HI[b]) ? BAND_HI[b] : tMax + 20;
    const pts = [[lo - oMax, oMax], [hi - oMax, oMax], [hi - oMin, oMin], [lo - oMin, oMin]];
    out.push(
      `<polygon points="${pts.map(([t, o]) => `${f(x(t))},${f(y(o))}`).join(" ")}" fill="${BAND_FILL[b]}" stroke="#ffffff" stroke-width="2"><title>${b}: 체감 ${BAND_RANGE[b]}</title></polygon>`,
    );
  }
  out.push(`</g>`);
  // 영역 안 구간 이름 (보정 +2.5 줄의 띠 가운데)
  const labelO = 2.5;
  for (const b of BANDS) {
    const lo = Math.max(BAND_LO[b] - labelO, tMin);
    const hi = Math.min(BAND_HI[b] - labelO, tMax);
    out.push(`<text x="${f(x((lo + hi) / 2))}" y="${f(y(labelO) + 5)}" font-size="15" font-weight="700" text-anchor="middle" fill="${BAND_INK[b]}">${b}</text>`);
  }
  // 보정 없음 기준선, 예시 센서 기온 선 (이름은 진한 영역이나 그림 밖에 둔다)
  const exampleBands = exampleRows.map((r) => r.band).sort();
  out.push(
    `<line x1="${L}" x2="${L + pw}" y1="${f(y(0))}" y2="${f(y(0))}" stroke="#ffffff" stroke-width="1.5" stroke-dasharray="5 4"/>`,
    `<text x="${L + 8}" y="${f(y(0) - 6)}" font-size="12" fill="#ffffff">보정 없음</text>`,
    `<line x1="${f(x(EXAMPLE_TEMP))}" x2="${f(x(EXAMPLE_TEMP))}" y1="${T}" y2="${T + ph}" stroke="#ffffff" stroke-width="1.5" stroke-dasharray="5 4"/>`,
    `<line x1="${f(x(EXAMPLE_TEMP))}" x2="${f(x(EXAMPLE_TEMP))}" y1="${T - 6}" y2="${T}" stroke="#191919" stroke-width="1"/>`,
    `<text x="${f(x(EXAMPLE_TEMP))}" y="${T - 10}" font-size="12" font-weight="600" text-anchor="middle" fill="#191919">센서 ${EXAMPLE_TEMP}℃: 사람에 따라 ${exampleBands[0]}~${exampleBands.at(-1)}</text>`,
    `<rect x="${L}" y="${T}" width="${pw}" height="${ph}" fill="none" stroke="#c2c2c2" stroke-width="1"/>`,
  );
  // 축
  for (let t = -10; t <= 20; t += 5) {
    out.push(
      `<line x1="${f(x(t))}" x2="${f(x(t))}" y1="${T + ph}" y2="${T + ph + 5}" stroke="#c2c2c2"/>`,
      `<text x="${f(x(t))}" y="${T + ph + 20}" font-size="12" text-anchor="middle" fill="#666666">${t}</text>`,
    );
  }
  for (const o of [-5, -2.5, 0, 2.5, 5]) {
    out.push(
      `<line x1="${L - 5}" x2="${L}" y1="${f(y(o))}" y2="${f(y(o))}" stroke="#c2c2c2"/>`,
      `<text x="${L - 9}" y="${f(y(o) + 4)}" font-size="12" text-anchor="end" fill="#666666">${o > 0 ? "+" + o : o}</text>`,
    );
  }
  out.push(
    `<text x="${L + pw / 2}" y="${H - 14}" font-size="13" text-anchor="middle" fill="#666666">센서 기온 (℃)</text>`,
    `<text transform="translate(18 ${T + ph / 2}) rotate(-90)" font-size="13" text-anchor="middle" fill="#666666">보정 합계 (℃)</text>`,
    `</svg>`,
    ``,
  );
  return out.join("\n");
}

// ---------------------------------------------------------------- 파일 쓰기
const version = serverVersion();
const mark = (b) => (b ? "✅" : "❌");
const pct = (r) => `${Math.round(r * 100)}%`;

const rationale = [
  "# 체감 기온 구간(B1~B6) 근거",
  "",
  `- 계산: closet-server \`${version}\`의 \`src/recommend/index.ts\`(feelTemp·bandOf·recommend)와 \`data/clothes.json\`(${clothes.length}벌)을 그대로 불러옴`,
  "- 다시 만들기: `node data/scripts/band_rationale.mjs` (closet-project 폴더에서)",
  "",
  "## 1. 구간과 추천 의복",
  "",
  "| 구간 | 체감 기온 | 아우터 MINIMAL | CASUAL | STREET | SPORTY | 상의 | 하의 | 소품 | 앞 구간과 달라지는 부위 |",
  "|---|---|---|---|---|---|---|---|---|---|",
  ...bandRows.map((r, i) => {
    const [, top, bottom, acc] = r.base.outfit;
    const diff = i === 0 ? "—" : changedSlots[i].length ? changedSlots[i].join(", ") : "**없음**";
    return `| ${r.band} | ${BAND_RANGE[r.band]} | ${r.byStyle.map(nameOf).join(" | ")} | ${nameOf(top)} | ${nameOf(bottom)} | ${nameOf(acc)} | ${diff} |`;
  }),
  "",
  `- 구간이 한 칸 바뀔 때마다 적어도 한 부위의 옷이 바뀐다: ${mark(changedSlots.slice(1).every((s) => s.length > 0))} → 6개 구간 중 겹치는(필요 없는) 구간이 없다`,
  `- 모든 구간에서 스타일 4종이 서로 다른 아우터를 받는다: ${mark(styleDistinct)} → 선호 스타일이 추천 결과를 실제로 바꾼다`,
  "",
  "## 2. 개인 보정이 구간을 얼마나 바꾸나",
  "",
  "| 보정 | 범위 | 단위 |",
  "|---|---|---|",
  "| BMI | 저체중 -1.0 / 정상 0.0 / 과체중 +1.0 | 고정 |",
  "| 피드백 | -3.0 ~ +3.0 | 하루 1회 ±0.5 |",
  "| 맞춤 요청 | -1.0 ~ +1.0 | 1회 ±0.5 (운영자 기준) |",
  `| **합계** | **${fmt(offsetMin)} ~ ${fmt(offsetMax)}** (${offsetTotals.length}가지) | 0.5 |`,
  "",
  `- 보정 합계의 최대 크기(${offsetMax}℃)가 구간 폭(5℃)과 같다. 센서 기온 -20~30℃를 0.01℃ 간격으로 모두 계산해 보면 개인 보정으로 구간이 움직이는 것은 **최대 ${maxShift}칸**이다${maxShiftAt ? ` (예: 센서 ${maxShiftAt.t.toFixed(2)}℃, 보정 ${fmt(maxShiftAt.o)})` : ""}.`,
  "- 즉 개인 차이는 추천을 한 칸 위아래로만 옮긴다. 체감이 아무리 달라도 15℃ 날에 롱패딩이 나오는 식의 어긋난 추천은 생기지 않는다.",
  "",
  "보정 합계별로 구간이 바뀌는 센서 기온의 비율 (-5~15℃, 0.01℃ 간격):",
  "",
  `| 보정 합계 | ${ratioRows.map((r) => fmt(r.o)).join(" | ")} |`,
  `|---|${ratioRows.map(() => "---").join("|")}|`,
  `| 구간이 바뀌는 비율 | ${ratioRows.map((r) => pct(r.ratio)).join(" | ")} |`,
  "",
  "-5~15℃ 사이 센서 기온 중 BMI 보정(±1)만으로도 20%에서 구간이 바뀌고, 피드백이 쌓일수록 그 비율이 커진다 (보정 크기 ÷ 구간 폭 5℃).",
  "",
  `같은 센서 기온 ${EXAMPLE_TEMP}℃, 다른 사람 (기본 스타일 순서):`,
  "",
  "| 사람 | 보정 합계 | 체감 기온 | 구간 | 아우터 | 상의 | 하의 | 소품 |",
  "|---|---|---|---|---|---|---|---|",
  ...exampleRows.map((r) => `| ${r.who} | ${fmt(r.offset)} | ${r.feelTempC.toFixed(2)}℃ | ${r.band} | ${r.outfit.map(nameOf).join(" | ")} |`),
  "",
  "![개인 보정이 바꾸는 추천 구간](band_offset_map.svg)",
  "",
  "## 3. 한계와 다음 단계",
  "",
  "- 이 자료는 규칙이 설계대로 동작하고 서로 모순이 없다는 근거다. 실제 사용자가 그 구간을 알맞다고 느끼는지는 아직 데이터가 없다.",
  "- 시연 뒤 구간별 체감 피드백(COLD/OK/HOT) 분포(FR-18, B7)를 보고, 어느 구간에서 COLD나 HOT이 많으면 그 경계나 보정 폭을 다시 검토한다.",
  "- 연구실 데이터가 연결되면 실제 캠퍼스 기온이 어느 구간에 주로 들어가는지 추가한다.",
  "",
];

const ac02 = [
  "# AC-02 확인표 (체감 기온 구간 판정)",
  "",
  `- 대상: closet-server \`${version}\`의 \`src/recommend/index.ts\``,
  "- 기대값: 통합 설계 문서 2.5 AC-02, 3.5 구간표, 5.3 A4 예시",
  `- 결과: ${ok ? `✅ ${checks.length}개 모두 일치` : `❌ ${failed.length}개 불일치`}`,
  "",
  "| 구분 | 입력 | 기대 | 실제 | 일치 |",
  "|---|---|---|---|---|",
  ...checks.map((c) => `| ${c.group} | ${c.input} | ${c.expected} | ${c.actual} | ${mark(c.expected === c.actual)} |`),
  "",
];

writeFileSync(join(outDir, "band_rationale.md"), rationale.join("\n"));
writeFileSync(join(outDir, "band_offset_map.svg"), offsetMapSvg());
writeFileSync(join(outDir, "ac02_check.md"), ac02.join("\n"));

console.log(`${ok ? "OK" : "FAIL"}: AC-02 확인 ${checks.length}개 중 불일치 ${failed.length}개 (closet-server ${version})`);
for (const c of failed) console.log(`  ❌ ${c.group} / ${c.input}: 기대 ${c.expected}, 실제 ${c.actual}`);
console.log(`보정 합계 ${fmt(offsetMin)}~${fmt(offsetMax)}, 구간 최대 이동 ${maxShift}칸`);
console.log(`결과: ${join(outDir, "band_rationale.md")}, ${join(outDir, "band_offset_map.svg")}, ${join(outDir, "ac02_check.md")}`);
process.exit(ok ? 0 : 1);
