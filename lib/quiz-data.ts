import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { getSsoUserFromRequest } from "@hams-fam/sso-client/core";
import type { QuizQuestion } from "./quiz-types";

type StoredQuestion = Omit<QuizQuestion, "stage"> & {
  lessonDays: number[];
  correctChoiceId: string;
  explanation: string;
};

import { getLanguage } from "./study-data";
import type { LanguageSlug } from "./types";
export function quizCourse(value: unknown): value is LanguageSlug {
  return typeof value === "string" && !!getLanguage(value);
}
export function questionStage(course: LanguageSlug, id: unknown) {
  if (typeof id !== "string") return null;
  const match = /^([a-z-]+)-s0([1-6])-q\d{3}$/.exec(id);
  return match && match[1] === course ? Number(match[2]) : null;
}
export const quizStages = [1, 2, 3, 4, 5, 6];
const banks = new Map<string, Promise<StoredQuestion[]>>();

export function loadQuizStage(quizCurriculum: LanguageSlug, stage: number) {
  if (!quizCourse(quizCurriculum) || !quizStages.includes(stage))
    throw new Error("Unknown quiz stage");
  const key = quizCurriculum + "/" + stage;
  const cached = banks.get(key);
  if (cached) return cached;
  const bank = readFile(
    join(
      process.cwd(),
      "db",
      "quiz",
      quizCurriculum,
      String(stage),
      "quiz.data",
    ),
    "utf8",
  )
    .then((contents) => {
      const data = JSON.parse(contents);
      if (
        data.schemaVersion !== 1 ||
        data.curriculum !== quizCurriculum ||
        data.stage !== stage ||
        !Array.isArray(data.questions) ||
        data.questions.length !== (quizCurriculum === "python" ? 200 : 100)
      ) {
        throw new Error("Invalid quiz bank");
      }
      return data.questions as StoredQuestion[];
    })
    .catch((error) => {
      banks.delete(key);
      throw error;
    });
  banks.set(key, bank);
  return bank;
}

export function quizRequiresLogin(stage: number) {
  return stage >= 5;
}

export function quizUser(request: Request) {
  return getSsoUserFromRequest(request);
}

export function quizResponse(body: object, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}
