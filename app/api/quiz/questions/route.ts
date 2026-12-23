import {
  loadQuizStage,
  quizCourse,
  questionStage,
  quizRequiresLogin,
  quizResponse,
  quizStages,
  quizUser,
} from "@/lib/quiz-data";
import { quizSize, type QuizQuestion } from "@/lib/quiz-types";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (typeof body?.curriculum !== "string")
    return quizResponse({ error: "invalid_input" }, 400);
  const course: unknown = body.curriculum;
  if (!quizCourse(course))
    return quizResponse({ error: "unsupported_curriculum" }, 404);
  const { scope, previousQuestionIds = [] } = body;
  if (
    (scope !== "random" && !quizStages.includes(scope)) ||
    !Array.isArray(previousQuestionIds) ||
    previousQuestionIds.length > quizSize ||
    previousQuestionIds.some((id) => !questionStage(course, id))
  ) {
    return quizResponse({ error: "invalid_input" }, 400);
  }
  const user = quizUser(request);
  if (scope !== "random" && quizRequiresLogin(scope) && !user) {
    return quizResponse({ error: "authentication_required" }, 401);
  }

  try {
    const stages =
      scope === "random"
        ? quizStages.filter((stage) => user || !quizRequiresLogin(stage))
        : [scope as number];
    const excluded = new Set(previousQuestionIds);
    const groups = await Promise.all(
      stages.map(async (stage) =>
        (await loadQuizStage(course, stage)).map((question) => ({
          ...question,
          stage,
        })),
      ),
    );
    const candidates = groups.flat().filter(({ id }) => !excluded.has(id));
    if (candidates.length < quizSize)
      return quizResponse({ error: "insufficient_questions" }, 409);

    const questions: QuizQuestion[] = [];
    for (let index = 0; index < quizSize; index++) {
      const target =
        index + Math.floor(Math.random() * (candidates.length - index));
      [candidates[index], candidates[target]] = [
        candidates[target],
        candidates[index],
      ];
      const { id, stage, prompt, code, choices } = candidates[index];
      questions.push({ id, stage, prompt, code, choices });
    }
    return quizResponse({ questions });
  } catch {
    return quizResponse({ error: "quiz_data_unavailable" }, 503);
  }
}
