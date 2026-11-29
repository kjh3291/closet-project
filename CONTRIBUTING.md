# 협업 규칙 (세 레포 공통)

| 항목 | 규칙 |
|---|---|
| 브랜치 | `main`은 항상 배포 가능한 상태. 작업은 `feat/이슈번호-설명`, `fix/…`, `docs/…` 브랜치에서 하고 PR로만 합친다. `main` 직접 푸시는 브랜치 보호로 막는다 |
| PR | 리뷰 1명 승인 후 **Squash** 병합. 서버·앱 연동이 바뀌면 상대 담당을 리뷰어로 지정. PR은 하루 안에 리뷰 |
| 이슈 | 모든 작업은 이슈로 시작. 라벨: 역할(`ble`, `ui`, `server`, `data`, `admin`) + 종류(`feat`, `bug`, `docs`). GitHub Projects 보드 하나에서 할 일 / 진행 / 리뷰 / 완료 |
| 커밋 | `feat: 패킷 파싱 추가 (#12)`처럼 종류와 이슈 번호 |
| CI | `closet-app`: Gradle 빌드·단위 테스트. `closet-server`: 타입 검사·린트·테스트, PR마다 Vercel 미리보기. CI가 실패하면 합치지 않는다 |
| 비밀키 | Supabase 서비스 키, 연구실 API 키, 관리자 비밀번호는 레포에 올리지 않는다. Vercel 환경 변수와 GitHub Secrets에만 두고, 레포에는 `.env.example`만 |
| API 변경 | ① 이 레포의 `api/openapi.yaml` 수정 PR(김재하 + 관련 담당 리뷰) → ② 서버 구현 PR → ③ 앱·관리자 화면 반영 PR. 명세에 없는 필드는 쓰지 않는다 |
| DB 변경 | `closet-server/supabase/migrations/`에 파일로만. Supabase 화면에서 직접 고치지 않는다 |
| 릴리스 | 시연 전 레포별 `v1.0.0` 태그, 앱 APK는 Releases에 |
| 공유 | 매일 저녁 단톡방에 어제 한 일 / 오늘 할 일 / 막힌 것 한 줄씩. 주 2회 짧은 통합 점검 |
