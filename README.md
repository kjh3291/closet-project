# closet-project

캠퍼스 옷장(오픈소스개발프로젝트 3조) — API 명세, 데이터 분석·검증, 설계 문서, 회의록, 테스트 결과

## 레포 구성
| 레포 | 내용 | 배포 |
|---|---|---|
| [closet-app](https://github.com/kjh3291/closet-app) | Android 앱 (Java) | APK (GitHub Releases) |
| [closet-server](https://github.com/kjh3291/closet-server) | API, 관리자 화면, 추천·동기화, DB 마이그레이션 | Vercel |
| closet-project (이 레포) | 명세·분석·문서 | 없음 |

## 구조
| 경로 | 내용 | 담당 |
|---|---|---|
| `api/openapi.yaml` | API 명세의 **유일한 기준** | 김재하 |
| `data/notebooks/` | 연구실 데이터 탐색, 구간 근거 | 서종혁 |
| `data/scripts/` | 테스트 데이터 생성, 전처리 검증 | 서종혁 |
| `data/results/` | 분석 결과, 발표용 표·그래프 | 서종혁 |
| `docs/design/` | 요구사항·아키텍처·ERD·화면 (통합 설계 문서) | 김재하 |
| `docs/meetings/` | 회의록 (`YYYY-MM-DD.md`, `TEMPLATE.md` 참고) | 전원 |
| `docs/tests/` | 통합·사용 테스트 시나리오와 결과 | 김재하 |

서비스에서 실제로 도는 추천·전처리 코드는 `closet-server`에만 둔다.

## 가짜 서버 (앱·관리자 화면 선개발용)
```bash
npx @stoplight/prism-cli mock api/openapi.yaml   # http://localhost:4010
```

## 일정 점검
11/30 통합 설계 문서 7.3 기준 (`docs/design/2026-11-30_통합설계문서.pdf`)

| 날짜 | 되어 있어야 할 것 |
|---|---|
| 12/1 (화) | 실기기 센서 BLE 광고 패킷 수신·파싱, 연구실 서버 학교 밖 접속 확인, openapi.yaml 초안과 가짜 서버, Supabase DB 테이블 생성 |
| 12/3 (목) | 실기기 수집 → API 서버 8단계 검증과 DB 저장 → 추천 화면(U2)에 체감 기온과 의복 표시 |
| 12/5 (토) | 수집 포인트 → 쿠폰 교환·쿠폰함, 피드백 후 추천 구간 변화, 옷장 착용 저장, 관리자 웹(M1~M4), 맞춤 요청(U9)과 운영자 검토(M6·M7), 설정(U10) |
| 12/6~7 | 초기화한 테스트 기기에 APK 설치 후 시연 리허설 2회, 수용 기준(AC-01~AC-08) 전 항목 확인 |

협업 규칙: [CONTRIBUTING.md](CONTRIBUTING.md)
