import {
  loadQuizStage,
  quizCourse,
  questionStage,
  quizRequiresLogin,
  quizResponse,
  quizUser,
} from "@/lib/quiz-data";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (
    typeof body?.curriculum !== "string" ||
    typeof body.questionId !== "string" ||
    typeof body.choiceId !== "string" ||
    !/^[a-d]$/.test(body.choiceId)
  ) {
    return quizResponse({ error: "invalid_input" }, 400);
  }
  const course: unknown = body.curriculum;
  if (!quizCourse(course))
    return quizResponse({ error: "unsupported_curriculum" }, 404);
  const stage = questionStage(course, body.questionId);
  if (!stage) return quizResponse({ error: "invalid_input" }, 400);
  if (quizRequiresLogin(stage) && !quizUser(request)) {
    return quizResponse({ error: "authentication_required" }, 401);
  }

  try {
    const question = (await loadQuizStage(course, stage)).find(
      ({ id }) => id === body.questionId,
    );
    if (!question) return quizResponse({ error: "question_not_found" }, 404);
    if (!question.choices.some(({ id }) => id === body.choiceId))
      return quizResponse({ error: "invalid_input" }, 400);
    const { correctChoiceId, explanation } = question;
    return quizResponse({
      lessonDays: question.lessonDays,
      correct: correctChoiceId === body.choiceId,
      correctChoiceId,
      explanation,
    });
  } catch {
    return quizResponse({ error: "quiz_data_unavailable" }, 503);
  }
}
