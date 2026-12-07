# C1 켜기 전 연구실 API 확인 · 실기기 인수 시험 기록

작성: 김재하(명세·통합). 기준: closet-server `main` `1ce6e3d`, closet-project `main` `26a6f27`, 시험 서버 `https://closet-server.vercel.app`.

이 문서는 **절차와 기록표**만 담는다. 실측 값(접속 결과, 수집 성공 횟수, 소요 시간)은 시험하는 사람이 아래 표에 채운다.

---

## 1. C1을 켜기 전에: Vercel에서 연구실 API 접속 확인

C1(`POST /internal/jobs/sync`)은 Vercel의 서버 함수가 연구실 API를 부르는 구조다. 학교 Wi-Fi나 개인 PC에서 연구실 API가 열리더라도, Vercel(서울 `icn1`)에서 열리는지는 따로 확인해야 한다. 그래서 정기 실행(cron)을 켜기 전에 **Vercel에 배포된 C1을 한 번만 직접 불러** 확인한다.

### 1-1. 선행 조건

| # | 할 일 | 담당 | 상태 |
| --- | --- | --- | --- |
| 1 | 연구실에서 받을 것: API 주소, 인증 방식, 응답 형식, **외부(클라우드)에서 접속 허용 여부와 IP 허용 목록 사용 여부** | 서종혁 · 오경원 → 연구실 | ☐ |
| 2 | `src/sync`의 `fetchLabLatest` 연결 PR 병합 (closet-project#7). 지금의 임시 어댑터는 `LAB_API_BASE_URL`이 있어도 항상 실패하므로, 이 PR 전에는 확인할 수 없다 | 서종혁 | ☐ |
| 3 | 앱 값과 연구실 정수 값이 겹칠 때의 처리 병합 (closet-server#29 / #30) | 박성호 | ☐ |
| 4 | Vercel 환경 변수 `LAB_API_BASE_URL`(일반), `LAB_API_KEY`(**Secret**) 입력 → Production·Preview 체크 → **Redeploy** | 김재하 | ☐ |
| 5 | cron 예약 한 줄(`cron.schedule('closet-sync', …)`)은 2번 PR에 넣지 말고, **이 문서 1-3이 통과한 뒤** 별도 PR로 적용 | 박성호 · 서종혁 | ☐ |

> **주의(확인 필요):** Vercel 무료(Hobby) 플랜은 나가는 IP가 고정되지 않는 것으로 알고 있다. 연구실 서버가 IP 허용 목록을 쓰거나 교내망에서만 열려 있으면 Vercel에서는 접속이 실패한다. 1번에서 꼭 물어본다.

### 1-2. 확인 방법 (한 번만 직접 호출)

`JOB_SECRET`은 화면·로그·이슈에 남지 않도록 환경 변수로만 다룬다.

PowerShell(Windows):

```powershell
$s = Read-Host -AsSecureString "JOB_SECRET"   # 입력값이 화면에 보이지 않는다
$env:JOB_SECRET = [Net.NetworkCredential]::new('', $s).Password
Measure-Command {
  try {
    $r = Invoke-WebRequest -Method Post -Uri "https://closet-server.vercel.app/internal/jobs/sync" `
         -Headers @{ Authorization = "Bearer $env:JOB_SECRET" }
    "$($r.StatusCode) $($r.Content)" | Out-Host
  } catch { "$($_.Exception.Response.StatusCode.value__) $($_.ErrorDetails.Message)" | Out-Host }
}
Remove-Item Env:JOB_SECRET
```

bash / Git Bash:

```bash
read -rs JOB_SECRET && curl -sS -w '\nHTTP %{http_code}  %{time_total}s\n' -X POST \
  -H "Authorization: Bearer $JOB_SECRET" https://closet-server.vercel.app/internal/jobs/sync; unset JOB_SECRET
```

- 이 호출은 C1 한 번 실행과 같다. 연구실 값이 `sensor_readings`(`source = LAB`)와 센서 최신값에 저장된다.
- 호출 뒤 관리자 화면의 동기화 상태(B1)에서 `last_success_at` 또는 `last_error`를 같이 본다.

### 1-3. 판정

| 결과 | 판정 | 다음 행동 |
| --- | --- | --- |
| `200`, `inserted` ≥ 1, B1에 `last_success_at` 갱신 | **통과** | 1-1의 5번(cron 예약) 진행 |
| `200`, `inserted` = 0 | 보류 | `dropped`(stale·duplicate·zero·out_of_range)와 Vercel 로그의 `[C1] 등록되지 않았거나 꺼진 센서` 경고 확인 → 센서 ID 변환·등록 확인 |
| `401` | 실패(우리 쪽) | Vercel `JOB_SECRET`과 입력값 일치 여부 |
| `500`, `last_error`에 `LAB_API_BASE_URL` | 실패(설정) | 4번 환경 변수 입력 후 Redeploy 했는지 |
| `500`, `last_error`에 시간 초과·연결 거부·DNS 오류 | 실패(접속) | 연구실 서버의 외부 접속·IP 허용 목록 문제일 가능성이 큼 → 연구실에 문의 |
| `500`, `last_error`에 연구실 응답 401·403 | 실패(인증) | `LAB_API_KEY` 값·헤더 이름 확인 |

### 1-4. 기록

| 일시(KST) | 배포 커밋 | HTTP | 소요(초) | `inserted` | `dropped` | `last_error` 요약 | 확인자 |
| --- | --- | --- | ---: | ---: | --- | --- | --- |
|  |  |  |  |  |  |  |  |

---

## 2. 실기기 인수 시험 (AC-01)

### 2-1. 센서 구분

| 센서 | 종류 | 인수 시험 집계 | 비고 |
| --- | --- | --- | --- |
| **S15** | 실제 연구실 센서 (사회과학대 입구) | **포함** | DB 활성 등록 완료 |
| 실제 센서 2 (ID 미정) | 실제 연구실 센서 | **포함** | 패킷 번호 → `S00` 변환 확인과 DB 활성 등록 필요 (오경원 · 박성호) |
| 실제 센서 3 (ID 미정) | 실제 연구실 센서 | **포함** | 위와 같음 |
| **S901** | 가상 센서 (서버 시험용) | **제외** | 실제로 방송하는 기기가 없다. A6 저장·중복 방지·포인트 같은 서버 동작 확인에만 쓰고, 성공률·15초 집계에 넣지 않는다 |

### 2-2. 합격 기준

| 항목 | 기준 |
| --- | --- |
| 수집 성공률 | 실제 센서 3곳 **각각** 10회 중 **9회 이상** 성공 |
| 성공의 정의 | U4에서 A6가 `201`을 받고 U5가 표시되며, **지도에서 고른 센서 ID = A6 응답의 `sensor_id` = U5에 표시된 센서 ID**. `points_earned`가 0이어도 성공이다(같은 센서 1시간 제한 때문에 2회차부터는 보통 0P) |
| 응답 시간 | **지도(U3)에서 수집 버튼을 누른 순간 → U5 결과 화면이 보인 순간**이 15초 이내인지 회차마다 기록 (U4 화면 진입·스캔·연구실 전송·A6 왕복을 모두 포함) |
| 응답 시간 판정(제안) | 성공한 회차가 모두 15초 이내면 통과. 기준을 "평균" 또는 "90%"로 할지는 팀 확인 필요 |
| DB 일치 | 각 회차의 기온·eCO₂·측정 시각이 `collections`에 같은 값으로 저장됨 |

### 2-3. 시험 전에 맞출 것

- [ ] 앱 빌드 커밋(closet-app), 서버 커밋, 명세 커밋을 아래 표에 적는다
- [ ] 앱 서버 주소는 고정 주소 `https://closet-server.vercel.app` (배포마다 생기는 주소는 로그인 보호 때문에 실패)
- [ ] 시험 계정은 테스트 계정으로 표시한다. 키·체중 원본과 토큰은 기록하지 않는다
- [ ] 휴대폰 시각 자동 설정 켜기 (`400 STALE_PACKET` 방지)
- [ ] 블루투스·정확한 위치 권한 허용, 센서에서 RSSI -80 dBm 이상 나오는 거리
- [ ] 시간 측정은 **화면 녹화**를 권장한다 (스톱워치보다 정확하고, 최종 시연 영상 자료로도 쓸 수 있다). 녹화에서 **지도의 수집 버튼을 누른 프레임**을 0초로 잡는다

**15초 예산 참고:** 시작점이 지도의 수집 버튼이므로 U4 화면이 뜨는 시간도 15초 안에 들어간다. U4는 스캔 최대 10초 + 연구실 전송 최대 3초를 쓸 수 있어, 최악이면 U4 진입·A6 왕복·U5 표시에 약 2초만 남는다. 15초를 넘는 회차가 나오면 스캔 시간과 연구실 전송 시간을 나눠 적어 두면 원인을 찾기 쉽다.

### 2-4. 시험 환경

| 항목 | 값 |
| --- | --- |
| 일시(KST) |  |
| 기기 · Android 버전 |  |
| closet-app 커밋 |  |
| closet-server 커밋 |  |
| closet-project 커밋 |  |
| 시험자 |  |

### 2-5. 회차 기록 (센서마다 한 장)

센서 ID: `S15`

앱·서버 커밋과 기기는 2-4 시험 환경 표에 적는다. 세 ID(지도에서 고른 것, A6 응답, U5 표시)가 하나라도 다르면 성공이 아니라 실패로 적고 비고에 어느 것이 달랐는지 남긴다.

| 회 | 시각(KST) | 지도에서 고른 센서 ID | 요청 번호 앞 8자리 | A6 응답 (HTTP / `error.code` / `sensor_id`) | U5 표시 센서 ID | 소요(초, 수집 버튼→U5) | 15초 이내 | DB 일치 | 비고(RSSI, 실패 원인) |
| ---: | --- | --- | --- | --- | --- | ---: | :---: | :---: | --- |
| 1 |  |  |  |  |  |  |  |  |  |
| 2 |  |  |  |  |  |  |  |  |  |
| 3 |  |  |  |  |  |  |  |  |  |
| 4 |  |  |  |  |  |  |  |  |  |
| 5 |  |  |  |  |  |  |  |  |  |
| 6 |  |  |  |  |  |  |  |  |  |
| 7 |  |  |  |  |  |  |  |  |  |
| 8 |  |  |  |  |  |  |  |  |  |
| 9 |  |  |  |  |  |  |  |  |  |
| 10 |  |  |  |  |  |  |  |  |  |

센서 ID: `____` (실제 센서 2, 기온 보정값이 있는 S1·S4·S6·S7·S10·S20·S21·S26·S33 중) — 위 표와 같은 형식으로 10회

센서 ID: `____` (실제 센서 3) — 위 표와 같은 형식으로 10회

### 2-6. 요약

| 센서 | 성공 / 시도 | 9/10 이상 | 15초 이내 / 성공 | 최대 소요(초) | DB 불일치 | 판정 |
| --- | ---: | :---: | ---: | ---: | ---: | :---: |
| S15 | / 10 |  |  |  |  |  |
|  | / 10 |  |  |  |  |  |
|  | / 10 |  |  |  |  |  |

### 2-7. DB 대조 (읽기 전용, Supabase SQL Editor)

시험 계정이 시험 시간대에 남긴 수집만 본다. 같은 측정값을 여러 번 수집하면 `sensor_readings`에는 한 줄만 남으므로(같은 센서·시각·출처는 건너뜀) 회차별 대조는 `collections`로 한다.

```sql
select left(request_id::text, 8) as req, sensor_id, temperature_c, eco2_ppm,
       measured_at at time zone 'Asia/Seoul' as measured_kst,
       created_at  at time zone 'Asia/Seoul' as saved_kst,
       rssi, points_earned
from public.collections
where sensor_id in ('S15' /*, 실제 센서 2, 3 */)
  and created_at between '2026-12-__ __:__+09' and '2026-12-__ __:__+09'
order by created_at;
```

### 2-8. 실패했을 때 남길 것

앱·서버·명세 커밋, 기기·Android 버전, 센서 ID, 발생 시각, 재현 순서, 요청 번호, HTTP 상태와 `error.code`. 증상별 확인 위치는 [BLE 연동 지침](https://github.com/kjh3291/closet-project/blob/docs/ble-onboarding-acceptance/docs/design/ble-collection-handoff.md)의 "오류가 발생했을 때"를 따른다. 인증 토큰·비밀키·키와 체중 원본은 남기지 않는다.
