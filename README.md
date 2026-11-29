# closet-project

데이터 분석·검증 자료와 프로젝트 문서
기존 `closet-data`와 `closet-docs`를 하나로 합친 레포입니다.

## 구조
| 경로 | 내용 |
|---|---|
| `api/openapi.yaml` | API 명세의 **유일한 기준** |
| `data/notebooks/` | 데이터 탐색·분석 |
| `data/scripts/` | 테스트 데이터 생성·전처리 검증 |
| `data/results/` | 분석 결과·발표용 그래프 |
| `docs/design/` | 요구사항·아키텍처·ERD·화면 설계 |
| `docs/meetings/` | 회의록 (`YYYY-MM-DD.md`) |
| `docs/tests/` | 통합 테스트 시나리오·결과 |

## 담당
김재하·서종혁 (전원 참여)

## 규칙
- 서비스 코드는 `closet-server`에만. 여기에는 분석·검증용 코드만 둔다
- 원본 대용량 데이터는 커밋하지 말고 위치만 `data/README`에 기록
