@AGENTS.md

# Claude project notes

작업을 시작할 때 `AGENTS.md` 전체와 관련 소스 파일을 먼저 읽는다. 이 서비스의 실제 기준은 다음과 같다.

- 8개 언어 과정, 과정별 160일, 총 1,280개 학습 데이터
- 브라우저 실행: Python, JavaScript, React, C, C#
- 작성·저장 전용: Java, Kotlin, Python LangGraph
- 로컬 초안: Zustand persist
- 서버 상태: TanStack Query
- 사용자 인증: HAMS SSO
- 클라우드 저장: Next.js Route Handler + Firebase Admin/Firestore

커리큘럼 JSON을 직접 수정하기 전에 생성 스크립트가 같은 값을 다시 만드는지 확인한다. 사용자 기능을 변경한 작업은 `HISTORY.md`에도 기록하고, 완료 전 `pnpm lint`와 `pnpm build`를 실행한다. 환경 변수와 인증 토큰은 출력하거나 클라이언트 코드로 이동하지 않는다.

모든 과정은 홈 카드의 퀴즈 모달을 사용한다. Python 기준으로 문항 원본은 `db/quiz/python/{1..6}/quiz.data`이고, 단계별 200문항을 `node scripts/validate-quiz.mjs`로 검사한다. 퀴즈 API의 5·6단계 인증과 출제 응답의 필드를 함께 점검한다. 구현 작업은 `docs/work`와 `WORK_HISTORY.md`에 기록한다.

## GPT 주제별 퀴즈

각 과정의 카드형 퀴즈에서 AI 생성은 로그인 사용자별로 서버에서만 수행한다. lib/ai-quiz-store.ts는 사용자 하위 세트와 회차를 분리한다. 출제 시 정답을 제외하고 완료된 본인 회차만 검토하도록 유지한다. 변경 시 node scripts/validate-ai-quiz.mjs로 대역 검증을 실행하고 실제 과금 호출은 분리한다.

AI 호출 실패와 문항 검증 실패를 구분하고 원격 오류 원문이나 입력을 로그에 남기지 않는다. 모델 목록에 표시되는 것만으로 실제 생성 성공을 판단하지 않는다.

신규 출제는 HAMS의 GPT 계정만 허용한다. 서버에서 SSO 세션의 모델과 서비스 접근 토큰으로 /api/sso/ai/generate를 호출한다. 직접 회원 키를 조회하거나 브라우저와 DB에 토큰을 전달하지 않는다. 기존 세트 조회와 채점에는 GPT 설정을 요구하지 않는다.

Python 외 7개 과정은 `scripts/quiz` 원본과 `node scripts/generate-quiz.mjs`로 단계별 100개씩 관리한다. Python 200개씩은 재생성 대상에서 제외한다. 출제·채점·학습 링크와 GPT 저장 세트 및 검토 회차의 과정 분리를 확인한다.
