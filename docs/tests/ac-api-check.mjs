// 수용 기준 AC-04·05·07·08을 실서버 API로 확인하는 스크립트 (Node 18 이상, 설치할 것 없음)
// 사용법: docs/tests/2026-12-05_통합테스트_시나리오.md 참고
//   node ac-api-check.mjs ac07
//   node ac-api-check.mjs ac04            → 새 테스트 계정을 만들어 확인 (토큰은 화면에 출력하지 않음)
//   node ac-api-check.mjs ac05 <reward_id> → 테스트용 품목(100P)으로 동시 교환 10건
//   node ac-api-check.mjs ac08            → 추위 요청을 주간 횟수+1번 보내기
// 환경 변수: BASE_URL(기본 https://closet-server.vercel.app), SENSOR_ID(기본 S15)
// 만든 테스트 계정의 user_id를 출력한다. 시험이 끝나면 SQL로 is_test = true로 바꿔 통계에서 뺀다.

import { randomUUID } from "node:crypto";

const BASE = (process.env.BASE_URL ?? "https://closet-server.vercel.app").replace(/\/$/, "");
const SENSOR = process.env.SENSOR_ID ?? "S15";

async function call(method, path, { token, body } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let data = null;
  try { data = await res.json(); } catch { /* 본문 없음 */ }
  return { status: res.status, data };
}

function check(name, ok, detail = "") {
  console.log(`${ok ? "✅" : "❌"} ${name}${detail ? `  (${detail})` : ""}`);
  return ok;
}

/** A1로 새 테스트 계정을 만든다. 토큰은 메모리에만 둔다 */
async function newUser() {
  const r = await call("POST", "/v1/users");
  if (r.status !== 201) throw new Error(`A1 실패: ${r.status} ${JSON.stringify(r.data)}`);
  console.log(`테스트 계정 user_id = ${r.data.user_id}  (끝나면 is_test = true로)`);
  return r.data.token;
}

function collectionBody(requestId) {
  return {
    request_id: requestId,
    sensor_id: SENSOR,
    temperature_c: 10.5,
    eco2_ppm: 600,
    measured_at: new Date().toISOString(), // 10분 이내여야 한다
    rssi: -60,
  };
}

// AC-07: 관리자 API는 토큰 없음 401, 일반 사용자 토큰 403
async function ac07() {
  const none = await call("GET", "/v1/admin/sensors");
  check("토큰 없이 /v1/admin/sensors → 401", none.status === 401, `받은 값 ${none.status}`);
  const token = await newUser();
  const user = await call("GET", "/v1/admin/sensors", { token });
  check("일반 사용자 토큰으로 /v1/admin/sensors → 401 또는 403", [401, 403].includes(user.status), `받은 값 ${user.status}`);
}

// AC-04: 같은 request_id 2번 → 같은 응답·포인트 1번, 같은 센서 1시간 안 재수집 → 저장되지만 0P
async function ac04() {
  const token = await newUser();
  const id = randomUUID();
  const body = collectionBody(id);
  const first = await call("POST", "/v1/collections", { token, body });
  const second = await call("POST", "/v1/collections", { token, body });
  check("1번째 수집 201", first.status === 201, `받은 값 ${first.status} ${first.status !== 201 ? JSON.stringify(first.data) : ""}`);
  check("같은 request_id 2번째도 같은 응답", second.status === first.status && JSON.stringify(second.data) === JSON.stringify(first.data));
  const me = await call("GET", "/v1/me", { token });
  console.log(`   잔액(A3) = ${JSON.stringify(me.data?.balance ?? me.data)}  → 100이면 1번만 적립된 것`);

  const again = await call("POST", "/v1/collections", { token, body: collectionBody(randomUUID()) });
  check("같은 센서 1시간 안 재수집 201", again.status === 201, `받은 값 ${again.status}`);
  check("그때 포인트 0P, 이유 SAME_SENSOR_WITHIN_HOUR",
    again.data?.points_earned === 0 && again.data?.points_reason === "SAME_SENSOR_WITHIN_HOUR",
    `points_earned=${again.data?.points_earned}, points_reason=${again.data?.points_reason}`);
}

// AC-05: 잔액 = 품목 가격(100P)인 상태에서 교환 10건을 동시에 → 201 1건, 409 9건
async function ac05(rewardId) {
  if (!Number.isInteger(rewardId)) throw new Error("reward_id(숫자)를 넣어 주세요: node ac-api-check.mjs ac05 <reward_id>");
  const token = await newUser();
  const col = await call("POST", "/v1/collections", { token, body: collectionBody(randomUUID()) });
  if (col.status !== 201 || col.data?.points_earned !== 100) {
    throw new Error(`준비 수집 실패: ${col.status} ${JSON.stringify(col.data)}`);
  }
  console.log(`   준비: 수집으로 잔액 ${col.data.balance}P`);
  const results = await Promise.all(
    Array.from({ length: 10 }, () =>
      call("POST", "/v1/redemptions", { token, body: { request_id: randomUUID(), reward_id: rewardId } })),
  );
  const ok = results.filter((r) => r.status === 201).length;
  const conflict = results.filter((r) => r.status === 409).length;
  check("동시 교환 10건 중 201은 1건", ok === 1, `201 ${ok}건`);
  check("나머지 9건은 409", conflict === 9, `409 ${conflict}건, 그 밖 ${10 - ok - conflict}건`);
  const coupons = await call("GET", "/v1/coupons", { token });
  const n = Array.isArray(coupons.data) ? coupons.data.length : coupons.data?.coupons?.length;
  console.log(`   쿠폰함(A13) 쿠폰 수 = ${n}  → 1이어야 한다`);
}

// AC-08 앞부분: 추위 요청을 주간 횟수보다 1번 더 보내면 마지막은 409 REQUEST_LIMIT_EXCEEDED
async function ac08() {
  const token = await newUser();
  const limit = Number(process.env.WEEKLY_LIMIT ?? 2); // 관리자 웹 M5에서 본 COLD_SENSITIVE 주간 횟수
  for (let i = 1; i <= limit + 1; i++) {
    const r = await call("POST", "/v1/requests", { token, body: { request_id: randomUUID(), request_type: "COLD_SENSITIVE" } });
    const last = i === limit + 1;
    check(`${i}번째 요청 → ${last ? "409 REQUEST_LIMIT_EXCEEDED" : "201"}`,
      last ? r.status === 409 && r.data?.error?.code === "REQUEST_LIMIT_EXCEEDED" : r.status === 201,
      `받은 값 ${r.status} ${r.data?.status ?? r.data?.error?.code ?? ""}`);
  }
  // 뒷부분: 운영자가 기준을 바꾸면 다음 요청부터 적용
  const rl = (await import("node:readline/promises")).createInterface({ input: process.stdin, output: process.stdout });
  await rl.question("\n관리자 웹 M5(판단 기준)에서 추위 요청 주간 횟수를 1 올리고 저장한 뒤 Enter를 누르세요...");
  rl.close();
  const after = await call("POST", "/v1/requests", { token, body: { request_id: randomUUID(), request_type: "COLD_SENSITIVE" } });
  check("기준을 바꾼 뒤 다음 요청 → 201", after.status === 201, `받은 값 ${after.status} ${after.data?.status ?? after.data?.error?.code ?? ""}`);
  console.log("   끝나면 M5 주간 횟수를 원래 값으로 되돌린다");
}

const [cmd, arg] = process.argv.slice(2);
const table = { ac04, ac05: () => ac05(Number(arg)), ac07, ac08 };
if (!table[cmd]) {
  console.log("사용법: node ac-api-check.mjs ac04 | ac05 <reward_id> | ac07 | ac08");
  process.exit(1);
}
console.log(`대상: ${BASE}  센서: ${SENSOR}\n`);
table[cmd]().catch((e) => { console.error("오류:", e.message); process.exit(1); });
