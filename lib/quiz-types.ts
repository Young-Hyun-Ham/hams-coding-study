export type QuizScope = number | "random";

export type QuizQuestion = {
  id: string;
  stage: number;
  prompt: string;
  code?: string;
  choices: { id: string; text: string }[];
};

export type QuizAnswer = {
  correct: boolean;
  correctChoiceId: string;
  explanation: string;
};

export const quizSize = 10;
