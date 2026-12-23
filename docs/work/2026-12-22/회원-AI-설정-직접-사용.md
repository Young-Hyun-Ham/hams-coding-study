# 회원 AI 설정 직접 사용

2026-12-22 한국시간

- `lib/quiz-member.ts`에서 별도 복호화 설정을 제거했다. 로그인 회원의 aiChatType, apiKey, chatModel을 사용한다. aiEnabled가 명시적으로 false이면 신규 생성을 차단한다.
- `scripts/validate-ai-quiz.mjs`에 세 필드만 있는 회원과 암호화된 키 차단 검사를 반영하고 README, AGENTS, CLAUDE와 이력을 수정했다.
- 기존 1,200문항 검사, 세 제공사 모의 테스트, 린트와 프로덕션 빌드가 통과했다.
- DB와 환경 파일, HAMS OAuth는 변경하지 않았다. HAMS OAuth가 암호화해 저장한 키는 지원하지 않는다. 실제 회원 키로 외부 호출은 수행하지 않았다.
