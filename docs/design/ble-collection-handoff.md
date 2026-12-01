# BLE 수집 및 프로필 연동 지침

오경원 담당 범위는 시작 설정(U1), 스캔·업로드(U4), 설정(U10), 패킷 파싱과 연구실 전송이다. U4의 성공 데이터는 김동효 담당 U5에 전달한다. 박성호 담당 API 서버는 A6 검증·저장·포인트 적립을 수행한다.

## 앱과 서버 계약

계약 기준은 [api/openapi.yaml](../../api/openapi.yaml)이다. 첨부 요구사항 명세 §2.2·§2.5, 시스템 아키텍처 §3.4, 통합 설계 §6.1·§7.4, API 명세 §5.3의 앱 담당 구간을 대조했다.

| 흐름 | 앱 처리 | API |
| --- | --- | --- |
| U1 시작 설정 | 블루투스·정확한 위치 권한 안내, 키·체중으로 BMI 구간 계산, 중복 없이 스타일 1~3개를 선택 순서대로 보냄 | A1 `POST /v1/users`로 익명 토큰을 받고, A2 `PUT /v1/me/profile`에 Bearer 토큰과 `bmi_band`, `styles` 전송 |
| U10 설정 | 서버의 현재 BMI 구간·피드백 보정 표시, 체형·스타일 수정. 앱의 입력 원본은 계산에만 사용 | A3 `GET /v1/me`, 저장 시 A2 |
| U4 스캔 | 최대 10초 동안 수집. RSSI ≥ -80 dBm, 측정 시각이 현재 기준 과거 600초부터 미래 60초 사이인 유효 패킷 중 신호가 가장 강한 것 선택 | 기온·eCO₂가 모두 0이거나 기온이 -30~50°C 밖이면 제외. 앱에서 번호를 조회할 수 없는 센서는 서버가 등록 여부를 검증 |
| U4 업로드 | 연구실 전송에 최초 1회와 최대 3회 재시도, 합계 3초 제한. 결과를 포함한 A6 본문을 저장한 뒤 보냄 | A6 `POST /v1/collections`. 재시도는 같은 UUID v4와 같은 본문을 재사용 |
| U4 → U5 | 201을 받은 경우에만 `CollectResult` 전달 가능. 센서 ID·이름·기온·eCO₂·RSSI·시각, 연구실 상태·재시도 수, A6 JSON 포함 | A6 `points_earned`가 0이어도 저장 성공이다. `points_reason`으로 화면에서 이유 표시 |

A6 요청 예시의 시각은 형식 설명용이다. 실제로 보낼 때는 유효 시간 내 측정값을 사용한다.

```json
{
  "request_id": "0b6e41c2-7248-45e1-821f-c2a7c9d31d7f",
  "sensor_id": "S12",
  "temperature_c": 3.12,
  "eco2_ppm": 612,
  "measured_at": "2026-12-03T00:12:30Z",
  "rssi": -67,
  "lab_sent": false
}
```

## 브랜치 준비

- Android 구현은 [closet-app의 `feat/android-ble-onboarding`](https://github.com/kjh3291/closet-app/tree/feat/android-ble-onboarding)에 있다. 이 지침과 수용 테스트는 [closet-project의 `docs/ble-onboarding-acceptance`](https://github.com/kjh3291/closet-project/tree/docs/ble-onboarding-acceptance)에 있다.
- 각자 저장소에서 `git fetch origin`으로 작업 브랜치를 확인한 뒤, 리뷰나 테스트는 해당 브랜치에서 진행한다. 기존 작업 브랜치에서는 먼저 커밋을 보존하고, 통합 기준 커밋을 팀과 맞춘 후 가져온다.
- API 필드를 바꿔야 하면 [협업 규칙](../../CONTRIBUTING.md)의 순서대로 명세 PR → 서버 PR → 앱 PR을 진행한다. 앱·서버 연동 PR은 상대 담당을 리뷰어로 지정한다. 통합 이슈와 PR에는 검증에 사용한 앱·서버·명세 커밋을 함께 남긴다.

## 담당자별 연결 지점

| 담당 | 연결 지점 | 함께 확인할 내용 |
| --- | --- | --- |
| 오경원 · BLE | `SensorIntegration.DECODER`와 `LAB_TRANSPORT`를 실제 규격에 연결한다. 등록된 시험 센서의 ID와 정상·오류 패킷 예시를 공유한다. | 연구실 전송이 실패해도 A6는 `lab_sent: false`로 진행한다. 연구실 전송 제한은 최초 시도를 포함해 총 3초이며 재시도는 최대 3회다. |
| 김동효 · Android UI | 앱의 `MainActivity.showUploadReceipt(CollectResult)`를 U5 화면으로 연결한다. 홈의 수집·설정 진입점은 기존 U4·U10 흐름으로 연결한다. | 201일 때만 U5로 이동한다. `sensorName`은 이름이 없으면 센서 ID로 표시한다. `labStatus`의 `SENT`, `FAILED`, `UNCONFIGURED`는 각각 완료, 실패, 설정 대기로 표시한다. 포인트와 새 의복은 `serverResponse()`의 `points_earned`, `points_reason`, `new_items`로 표시한다. |
| 박성호 · API/DB | A1·A2·A3·A6를 구현한 뒤 시험용 HTTPS 서버 주소와 활성 센서 ID를 공유한다. | A1 201 토큰을 A2·A3·A6에서 재사용한다. 같은 요청 번호와 본문은 첫 응답과 같은 결과를 돌려주고 포인트는 한 번만 기록한다. 같은 번호에 다른 본문은 `409 REQUEST_ID_CONFLICT`다. |
| 김재하 · 명세·통합 | 명세와 앱·서버 변경을 대조하고 아래 팀 확인 사항을 확정한다. | `lab_sent` 전송 순서, 센서 이름의 출처, U10 맞춤 요청 보정값을 확정한 뒤 공통 테스트 결과에 반영한다. |

앱 담당자가 화면을 합칠 때는 한 앱의 권한 설정, 서버 주소, 익명 세션을 함께 사용한다. U5는 U4의 `CollectResult`를 받아 표시하고 A6를 다시 호출하지 않는다.

## 연동 검증 순서

12월 1일 확인 기준으로 [closet-server `main`](https://github.com/kjh3291/closet-server/tree/04ff09ddd6ff1d930c79a0a7d8ee65332e4ad7d6)과 [`develop`](https://github.com/kjh3291/closet-server/tree/8da1a528f539ad33808235c41651b4eb2979b163)에는 A1·A2·A3·A6 구현이 없다. 현재는 1단계를 진행하고, API 배포와 센서 규격 연결이 끝나면 2~4단계를 진행한다.

1. **모의 서버로 화면과 계약 확인.** 명세 브랜치에서 `npx @stoplight/prism-cli mock api/openapi.yaml`을 실행한다. 앱 브랜치에서 `./gradlew :app:assembleDebug :app:testDebugUnitTest :app:lintDebug`로 빌드하고 에뮬레이터에 설치한다. 기본 주소는 `http://10.0.2.2:4010`이다. U1에서 설정을 저장한 뒤 **테스트 센서로 수집**과 U10을 확인한다. Prism은 요청과 응답 형식 점검용이다. 포인트 적립, 중복 저장, 실제 BLE 성공률은 다음 단계에서 확인한다.
2. **시험 서버와 실제 센서 연결.** `./gradlew :app:assembleDebug -PclosetApiUrl=https://closet-staging.example.com`에서 예시 주소를 API 담당이 공유한 HTTPS 주소로 바꾼다. 주소는 호스트까지만 지정한다. 실제 센서 디코더를 연결한 앱으로 A1 → A2 → A3, 이어서 U4 → A6 → U5 순서로 확인한다.
3. **오류와 재시도 확인.** A6 응답 유실을 재현한 뒤 앱의 **업로드 다시 시도**를 누른다. 앱 재시작을 포함해 UUID와 본문이 같고, 서버에 수집·포인트가 중복 기록되지 않는지 확인한다. 연구실 실패 또는 미설정인 경우에도 `lab_sent: false`가 전송되는지 확인한다. 미등록 센서, 오래된 패킷, 신호 약함, 인증 실패는 U4에서 확인한다.
4. **기록 공유.** [수용 테스트 초안](../tests/ble-onboarding-acceptance.md)에 결과를 남긴다. 문제가 있으면 앱·서버·명세 커밋, 기기·Android 버전, 센서 ID, 발생 시각(UTC), 재현 순서, A6 요청 번호, HTTP 상태와 `error.code`를 공유한다. 인증 토큰·비밀키·키와 체중 원본은 기록에서 제외한다.

## 오류가 발생했을 때

| 증상 | 먼저 확인할 곳 |
| --- | --- |
| 모의 서버에 연결되지 않음 | Prism이 실행 중인지, 에뮬레이터용 기본 debug 빌드인지 확인한다. 별도 HTTPS 주소를 지정하면 테스트 센서 버튼이 숨겨진다. |
| `401 UNAUTHORIZED` | A1에서 받은 익명 토큰이 같은 호스트의 A2·A3·A6에 Bearer로 들어가는지 확인한다. 앱은 인증 실패로 보류된 A6를 유지하므로 인증을 해결한 뒤 같은 요청을 다시 보낸다. |
| `404 UNKNOWN_SENSOR` | 실제 센서 ID가 시험 DB에 활성 상태로 등록됐는지 확인한다. |
| `400 STALE_PACKET` 또는 `422 WEAK_SIGNAL` | 측정 시각이 UTC인지, 앱과 서버 시계가 맞는지, RSSI가 -80 dBm 이상인지 확인한다. |
| `409 REQUEST_ID_CONFLICT` | 같은 번호의 기존 요청과 센서값·시각·`lab_sent`가 달라진 지점을 비교한다. 재시도는 기존 본문 그대로 보내고, 새 수집에 새 번호를 사용한다. |
| 네트워크 오류·`408`·`429`·`5xx` | 연결이나 서버 상태가 회복되면 **업로드 다시 시도**를 누른다. 보류된 본문을 다시 보내며 연구실 전송은 반복하지 않는다. |
| `201`인데 0P 또는 U5 미표시 | 0P는 저장 성공이며 `points_reason`에 따라 안내한다. U5가 뜨지 않으면 `CollectResult` 전달과 A6 응답 필드를 확인한다. |

## 팀 확인 사항

| 항목 | 확인 근거와 초안의 처리 |
| --- | --- |
| 연구실 전송과 A6 순서 | 첨부 요구사항·아키텍처는 병렬 처리, 첨부 API PDF 5쪽은 U5에서만 연구실 결과 표시를 명시한다. 저장소 A6는 최종 `lab_sent`를 필수로 정의한다. 초안은 최대 3초 내 연구실 결과를 확정하고 A6를 호출한다. 병렬 처리가 필요하면 A6 계약을 먼저 합의해야 한다. |
| 센서 이름 | 첨부 API PDF는 A6 성공 예시에 `sensor_name`을 포함하지만 저장소 A6에는 없다. 초안은 디코더가 제공한 이름을 사용하고, 이름이 없으면 센서 ID를 전달한다. 실제 이름은 센서 목록이나 A5 연동 방식을 UI 담당과 합의한다. |
| U10 맞춤 요청 보정 | 첨부 통합 설계 U10은 맞춤 요청 보정값 표시를 요구한다. 저장소 A3에는 BMI 구간과 피드백 보정만 있다. 맞춤 요청 보정값의 공급 경로와 A3 확장 여부를 PM·서버 담당과 확인한다. |
| 실제 BLE 광고 포맷 | 연구실에서 광고 필드 위치(서비스 또는 제조사 데이터), 식별자, 바이트 순서, 센서 ID·기온·eCO₂·시각 표현, 정상·오류 패킷 예시를 받으면 앱의 `BleScanner.Decoder`에 연결한다. |
| 연구실 API | `mode=mobile`의 주소·메서드·요청 필드·응답과 재시도 조건, 앱 네트워크에서의 접근 가능 여부를 확인하고 `LabUpload.Transport`에 연결한다. 인증이 필요하면 장기 공유 키를 APK에 넣지 않는 연동 방식을 합의한다. |

실기기 검증에 쓸 항목은 [수용 테스트 초안](../tests/ble-onboarding-acceptance.md)에 정리했다.
