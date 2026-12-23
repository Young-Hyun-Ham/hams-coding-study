# 헤더와 퀴즈 AI 상태 표시 수정

2026-12-22 한국시간

- `lib/session-user.ts`에서 회원 문서 조회 실패나 설정 충돌이 로그인 세션의 AI ON을 OFF로 바꾸던 문제를 수정했다. 회원정보와 퀴즈 앱의 로컬 Firebase 프로젝트가 서로 달라 회원 문서를 찾지 못할 수 있다.
- `components/auth-query.ts`의 공통 상태 표시를 `site-header.tsx`, `quiz-launcher.tsx`에 적용하고 `site-header.module.css`에 모바일 및 테마 스타일을 추가했다. 퀴즈를 열 때 세션을 갱신한다.
- `scripts/validate-ai-quiz.mjs`의 키 누락·암호화·상태 불일치·비활성 회귀 검사와 기존 1,200문항 검사, 모의 세션을 사용한 헤더·팝업 렌더링 검사를 통과했다.
- DB, OAuth, 환경 설정은 그대로 유지했다. 실제 사용자 계정의 키 상태와 유료 생성은 확인하지 않았다. 직접 사용 가능한 키가 없으면 신규 생성은 계속 제한된다.
