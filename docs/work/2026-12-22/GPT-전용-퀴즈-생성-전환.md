# GPT 전용 퀴즈 생성 전환

2026-12-22 한국시간

- `lib/session-user.ts`, `lib/quiz-provider.ts`, `lib/ai-quiz-store.ts`에서 로그인한 GPT 사용자의 모델과 SSO 접근 토큰으로 HAMS OAuth의 생성 API를 호출한다. 직접 제공사 호출과 `lib/quiz-member.ts`를 제거했다.
- `components/auth-query.ts`, `components/quiz-launcher.tsx`에서 회원 키 필드를 제거하고 GPT 설정 및 재로그인 안내를 추가했다. README와 프로젝트 지침 및 이력을 갱신했다.
- DB 이전은 없다. 저장된 세트는 기존 제공사와 무관하게 조회, 풀이, 검토할 수 있다. HAMS OAuth와 환경 파일은 수정하지 않았다.
- 기존 1,200문항 검사와 `scripts/validate-ai-quiz.mjs`의 모의 OAuth 요청, GPT 외 생성 차단, 토큰 만료와 키 오류 구분, 저장본 재풀이 검사를 통과했다. 실제 계정의 유료 생성은 확인하지 않았다.
