# 퀴즈 카드 선택과 Gemini 주제별 퀴즈 구현

2026-12-22 (한국시간) · [설계](../../history/2026-12-22/퀴즈-카드-선택과-Gemini-주제별-퀴즈.md)

## 주요 변경과 파일

- `app/page.tsx`, `components/quiz-launcher.tsx`, `components/quiz-modal.module.css`에 Python 범위·보기 카드, 주제 입력, 저장 목록, 이어 풀기, 재풀이, 전체·오답 검토를 구현했다. 목록과 회차는 진입 시 새로 조회하고 계정 변경 시 화면 상태를 초기화한다.
- `lib/quiz-data.ts`, `app/api/quiz/answers/route.ts`에서 기존 문제 채점 후 학습 일차를 제공한다.
- `app/api/quiz/ai/[...path]/route.ts`, `lib/ai-quiz-store.ts`, `lib/gemini-quiz.ts`, `lib/ai-quiz-validation.ts`에 본인 인증, 10문항 생성과 검증, 저장·채점 및 검토를 구현했다. 동시 생성 1건, 하루 기본 5건, 호출 제한 55초를 적용했다.
- `scripts/validate-ai-quiz.mjs`와 README, AGENTS, CLAUDE, HISTORY, WORK_HISTORY를 갱신했다.

## DB 변경

Firestore의 `hcsUserProgress/{userId}` 아래에 `quizRequests`, `quizSets`와 하위 `questions`, `quizAttempts`, `quizLimits`, `quizTopics`를 첫 사용 시 생성한다. 별도 마이그레이션이나 운영 DB 쓰기는 수행하지 않았다. 파일 문항 및 기존 학습 데이터는 유지했다.

## 검증 결과

- 기존 1,200문항 검사와 신규 모의 검증을 통과했다. 생성 응답 검증, 소유자 제한, 미완료 검토 차단, 중복 생성·제출, 8점 집계와 재풀이를 확인했다.
- `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm build` 통과. 로컬 프로덕션 서버에서 비로그인 AI 목록 및 5단계 거부, 랜덤 10문항과 채점 후 학습 일차를 확인했다.

## 미완료 사항

테스트 계정으로 실제 Gemini 모델과 비용, SSO, Firestore 트랜잭션 및 직접 접근 제한을 확인해야 한다. 모바일·키보드·테마별 화면 검증과 보관·삭제 정책 확정이 남았다. 모의 검증은 실제 생성 내용의 정확성과 동시 요청 경합을 보장하지 않는다.
