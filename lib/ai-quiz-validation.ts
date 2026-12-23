export class GenerationError extends Error {
  constructor(
    readonly status: number,
    readonly reason: string,
    message: string,
    readonly upstreamStatus?: number,
  ) {
    super(message);
  }
}
function valid(ok: unknown, reason: string, message: string): asserts ok {
  if (!ok) throw new GenerationError(422, reason, message);
}
export function check(ok: unknown, status = 400): asserts ok {
  if (!ok) throw new Error(String(status));
}
export const kinds = ["개념", "호출", "결과", "디버깅", "응용"];
export function validateQuiz(data: unknown, previous: string[] = []) {
  const seen = new Set(previous);
  valid(
    Array.isArray(data),
    "invalid_format",
    "AI 응답이 문항 목록 형식과 다릅니다.",
  );
  check(data.length, 400);
  valid(
    data.length === 10,
    "question_count",
    "AI가 10문항 중 " + data.length + "개를 반환했습니다.",
  );
  const questions = data.map((item, i) => {
    const number = i + 1 + "번 문항";
    valid(
      item && typeof item === "object",
      "invalid_question",
      number + "의 형식이 잘못되었습니다.",
    );
    const clean = (v: unknown, max = 1500) => {
      valid(
        typeof v === "string" && v.trim() && v.length <= max,
        "invalid_text",
        number + "의 필수 내용이 비어 있거나 너무 깁니다.",
      );
      return v.trim();
    };
    const prompt = clean(item.prompt),
      code =
        item.code == null ||
        (typeof item.code === "string" && !item.code.trim())
          ? ""
          : clean(item.code, 3000);
    const signature = JSON.stringify([prompt, code]).replace(/\s+/g, " ");
    valid(
      !seen.has(signature),
      "duplicate_question",
      number + "이 다른 문제와 중복됩니다.",
    );
    seen.add(signature);
    const kind = clean(item.kind),
      correctChoiceId = clean(item.correctChoiceId).toLowerCase();
    valid(
      kinds.includes(kind) &&
        /^[a-d]$/.test(correctChoiceId) &&
        Array.isArray(item.choices) &&
        item.choices.length === 4,
      "invalid_choices",
      number + "의 유형 또는 보기·정답 형식이 잘못되었습니다.",
    );
    const texts: string[] = item.choices.map((v: unknown) => clean(v, 500));
    valid(
      new Set(texts).size === 4,
      "duplicate_choice",
      number + "에 같은 보기가 두 번 이상 있습니다.",
    );
    return {
      id: "q" + (i + 1),
      kind,
      prompt,
      code,
      signature,
      choices: texts.map((text, j) => ({ id: "abcd"[j], text })),
      correctChoiceId,
      explanation: clean(item.explanation),
      studyNote: ["concept", "example", "caution"]
        .map((key) => clean(item[key]))
        .join("\n\n"),
    };
  });
  valid(
    new Set(questions.map((q) => q.kind)).size >= 3,
    "kind_count",
    "AI가 세 종류 미만의 문제 유형을 생성했습니다.",
  );
  return questions;
}
export function submission(
  ids: string[],
  answers: { choiceId: string }[],
  questionId: string,
  choiceId: string,
) {
  check(/^[a-d]$/.test(choiceId));
  const i = ids.indexOf(questionId);
  check(i >= 0 && i <= answers.length, 409);
  if (i === answers.length) return true;
  check(answers[i].choiceId === choiceId, 409);
  return false;
}
