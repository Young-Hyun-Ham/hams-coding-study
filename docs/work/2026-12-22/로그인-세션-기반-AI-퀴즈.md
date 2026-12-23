# 로그인 세션 기반 AI 퀴즈

2026-12-22 한국시간

- `components/auth-query.ts`의 SessionUser에 aiChatType, apiKey, chatModel을 추가했다. `app/api/auth/me/route.js`와 `lib/session-user.ts`에서 브라우저에는 키 상태만 전달한다. SSO가 키를 생략하면 본인 회원 정보의 제공사와 모델을 대조해 서버에서만 보완한다.
- `components/quiz-launcher.tsx`는 로그인 사용자 정보로 생성 가능 여부를 판단한다. `lib/ai-quiz-store.ts`와 `lib/quiz-member.ts`는 서버 세션을 사용한다. 별도 퀴즈 프로필 API를 제거했다.
- `scripts/validate-ai-quiz.mjs`로 세션 우선 처리, 회원 설정 불일치, 키 비노출 및 제공사 3종을 모의 검증했다. 기존 1,200문항 검사도 통과했다.
- DB, 환경 파일과 OAuth는 수정하지 않았다. 직접 사용할 수 있는 키만 지원한다. 실제 로그인 계정의 유료 생성은 검증하지 않았다.
