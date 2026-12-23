# Gemini 퀴즈 502 오류 진단 및 수정

2026-12-22 한국시간

- 기존 생성 요청 1회에서 Google의 404 NOT_FOUND를 확인했다. 서버가 이를 502로 바꾸면서 문항 검증 오류로 표시했다. 모델 목록에 기존 모델도 표시되어 404의 세부 원인은 확정하지 못했다.
- `lib/gemini-quiz.ts`의 기본값을 [Google의 대체 모델 안내](https://ai.google.dev/gemini-api/docs/deprecations)에 따라 `gemini-3.5-flash-lite`로 변경했다. 별도 서버 모델 설정이 있으면 해당 값을 우선한다.
- `lib/ai-quiz-validation.ts`, `lib/ai-quiz-store.ts`, `components/quiz-launcher.tsx`에서 호출·파싱·문항 오류를 구분하고 빈 코드와 대문자 정답 ID를 정규화했다. README, AGENTS, CLAUDE와 이력을 갱신했다.
- 기존 파일 문항 검사와 `scripts/validate-ai-quiz.mjs`의 모의 오류 및 분할 응답 검사를 통과했다. DB 구조와 저장된 기록은 변경하지 않았다.
- 추가 외부 확인은 모델 목록 조회로 제한했다. 변경된 모델의 실제 생성과 저장은 미검증 상태다.
