import "server-only";
import { createHash } from "node:crypto";
import { quizUser, quizResponse } from "./quiz-data";
import { getFirebaseAdminDb } from "./firebase-admin";
import { getCurriculum, getLesson, getLanguage } from "./study-data";
import { generate } from "./quiz-provider";
import { gptConfig } from "./session-user";
import {
  GenerationError,
  check,
  submission,
  validateQuiz,
} from "./ai-quiz-validation";
import type { DocumentData } from "firebase-admin/firestore";

function requireData(data: DocumentData | undefined) {
  check(data, 404);
  return data;
}
function publicQuestion(q: DocumentData) {
  const { id, code, prompt, choices } = q;
  return { id, code, prompt, choices };
}
function feedback(q: DocumentData, choiceId: string) {
  const { correctChoiceId, explanation, studyNote, lessonDays } = q;
  return {
    choiceId,
    correctChoiceId,
    correct: choiceId === correctChoiceId,
    explanation,
    studyNote,
    lessonDays,
  };
}
function related(topic: string, course: Parameters<typeof getCurriculum>[0]) {
  const terms = topic.split(/\s+/).filter((t) => t.length >= 2 && t !== "퀴즈");
  return getCurriculum(course)
    .filter((l) => getLesson(course, l.day)?.published)
    .map((l) => ({
      day: l.day,
      n: terms.filter((t) => l.title.includes(t)).length,
    }))
    .filter((x) => x.n)
    .sort((a, b) => b.n - a.n)
    .slice(0, 2)
    .map((x) => x.day);
}
const valid = (id: unknown): id is string =>
  typeof id === "string" && /^[a-zA-Z0-9]{20}$/.test(id);
function fresh(setId: string) {
  return {
    setId,
    startedAt: Date.now(),
    answers: [],
    score: 0,
    status: "playing",
  };
}

export async function handleQuiz(
  request: Request,
  ctx: { params: Promise<{ path: string[] }> },
) {
  try {
    const user = quizUser(request);
    check(user, 401);
    const db = getFirebaseAdminDb();
    check(db, 503);
    const { path } = await ctx.params;
    const [area, id, action] = path;
    const post = request.method === "POST";
    const params = new URL(request.url).searchParams;
    if (post)
      check(
        request.headers.get("content-type")?.startsWith("application/json"),
      );
    const body = post ? await request.json().catch(() => null) : {};
    check(body && typeof body === "object");
    const slug = params.get("curriculum") ?? body.curriculum ?? "python";
    const language = typeof slug === "string" ? getLanguage(slug) : undefined;
    check(language && (!body.curriculum || body.curriculum === slug), 400);
    const account = db.collection("hcsUserProgress").doc(user.id);
    // Preserve existing Python sets and keep all other course histories separate.
    const root =
      language.slug === "python"
        ? account
        : account.collection("quizCourses").doc(language.slug);
    const sets = root.collection("quizSets"),
      attempts = root.collection("quizAttempts"),
      requests = root.collection("quizRequests");
    if (path.length === 1 && post) {
      check(
        typeof body.requestId === "string" &&
          /^[a-f0-9-]{36}$/.test(body.requestId),
      );
      const req = requests.doc(body.requestId);
      if (area === "sets") {
        check(
          body.curriculum === language.slug && typeof body.topic === "string",
        );
        const topic: string = body.topic.trim();
        check(topic && topic.length <= 200);
        const digest = createHash("sha256").update(topic).digest("hex");
        const quota = account.collection("quizLimits").doc("generation");
        const history = root.collection("quizTopics").doc(digest);
        const set = sets.doc(),
          attempt = attempts.doc();
        const ids = { setId: set.id, attemptId: attempt.id };
        const existing = await db.runTransaction(async (tx) => {
          const old = (await tx.get(req)).data();
          const now = Date.now();
          if (old) {
            check(old.digest === digest, 409);
            if (old.status === "done")
              return quizResponse({
                setId: old.setId,
                attemptId: old.attemptId,
              });
            check(old.status === "pending" && old.until > now, 409);
            return quizResponse({ pending: true }, 202);
          }
          gptConfig(request, user);
          const limit = (await tx.get(quota)).data();
          if (limit?.until > now)
            throw new GenerationError(
              429,
              "quiz_busy",
              "이미 생성 중인 퀴즈가 있습니다. 잠시 후 내 퀴즈에서 확인하세요.",
            );
          const until = now + 150000;
          tx.set(quota, { until, owner: req.id });
          tx.create(req, { digest, status: "pending", until, createdAt: now });
          return null;
        });
        if (existing) return existing;
        try {
          const prev = (await history.get()).data()?.signatures || [];
          const config = gptConfig(request, user);
          const questions = validateQuiz(
            await generate(topic, config, language),
            prev,
          );
          const lessonDays = related(topic, language.slug);
          await db.runTransaction(async (tx) => {
            const lock = (await tx.get(quota)).data();
            check(lock?.owner === req.id && lock.until > Date.now(), 409);
            tx.create(set, {
              topic,
              curriculum: language.slug,
              createdAt: Date.now(),
              model: config.model,
              provider: "gpt",
              schemaVersion: 1,
              questionIds: questions.map((q) => q.id),
              latest: attempt.id,
            });
            for (const q of questions)
              tx.create(set.collection("questions").doc(q.id), {
                ...q,
                lessonDays,
              });
            tx.set(history, { signatures: questions.map((q) => q.signature) });
            tx.create(attempt, fresh(set.id));
            tx.update(req, { ...ids, status: "done" });
            tx.update(quota, { until: 0 });
          });
          return quizResponse(ids);
        } catch (e) {
          await db.runTransaction(async (tx) => {
            const lock = (await tx.get(quota)).data();
            if ((await tx.get(req)).data()?.status === "pending") {
              tx.update(req, { status: "failed" });
              if (lock?.owner === req.id) tx.update(quota, { until: 0 });
            }
          });
          throw e;
        }
      }
      check(area === "attempts" && valid(body.setId));
      const set = sets.doc(body.setId);
      const attemptId = await db.runTransaction(async (tx) => {
        const old = (await tx.get(req)).data();
        if (old) {
          check(old.setId === set.id && old.replay, 409);
          return old.attemptId;
        }
        const data = requireData((await tx.get(set)).data());
        let latest = attempts.doc(data.latest);
        if (requireData((await tx.get(latest)).data()).status === "done") {
          latest = attempts.doc();
          tx.create(latest, fresh(set.id));
          tx.update(set, { latest: latest.id });
        }
        tx.create(req, { setId: set.id, attemptId: latest.id, replay: true });
        return latest.id;
      });
      return quizResponse({ attemptId });
    }
    if (area === "sets" && !post && !id) {
      let query = sets.orderBy("createdAt", "desc");
      const after = params.get("after");
      if (after) {
        check(valid(after));
        const cursor = await sets.doc(after).get();
        check(cursor.exists, 404);
        query = query.startAfter(cursor);
      }
      const docs = (await query.limit(11).get()).docs;
      return quizResponse({
        sets: docs.slice(0, 10).map((d) => ({
          id: d.id,
          topic: d.get("topic"),
          createdAt: d.get("createdAt"),
          count: d.get("questionIds").length,
        })),
        next: docs.length > 10 ? docs[9].id : null,
      });
    }
    check(area === "attempts" && path.length <= 3, 404);
    if (!id) {
      const setId = params.get("setId");
      check(valid(setId));
      check((await sets.doc(setId).get()).exists, 404);
      const docs = (await attempts.where("setId", "==", setId).get()).docs;
      return quizResponse({
        attempts: docs
          .map((d) => ({
            id: d.id,
            startedAt: d.get("startedAt"),
            count: d.get("answers").length,
            score: d.get("status") === "done" ? d.get("score") : null,
          }))
          .sort((a, b) => b.startedAt - a.startedAt),
      });
    }
    check(valid(id), 404);
    const attempt = attempts.doc(id);
    return await db.runTransaction(async (tx) => {
      const a = requireData((await tx.get(attempt)).data());
      const set = sets.doc(a.setId);
      const ids: string[] = requireData((await tx.get(set)).data()).questionIds;
      const read = async (qid: string) =>
        requireData(
          (await tx.get(set.collection("questions").doc(qid))).data(),
        );
      const index = a.answers.length;
      if (post) {
        check(action === "answers" && typeof body.choiceId === "string");
        const { choiceId, questionId } = body;
        const add = submission(ids, a.answers, questionId, choiceId);
        const result = feedback(await read(questionId), choiceId);
        const score = a.score + Number(add && result.correct);
        if (add)
          tx.update(attempt, {
            answers: [
              ...a.answers,
              {
                questionId,
                choiceId,
                correct: result.correct,
                submittedAt: Date.now(),
              },
            ],
            score,
            ...(index + 1 === ids.length
              ? { status: "done", completedAt: Date.now() }
              : {}),
          });
        return quizResponse({ ...result, score });
      }
      if (action === "review") {
        check(a.status === "done", 409);
        return quizResponse({
          items: await Promise.all(
            ids.map(async (qid, i) => {
              const q = await read(qid);
              return {
                ...publicQuestion(q),
                ...feedback(q, a.answers[i].choiceId),
              };
            }),
          ),
        });
      }
      check(!action, 404);
      return quizResponse({
        index,
        score: a.score,
        setId: a.setId,
        question:
          index < ids.length ? publicQuestion(await read(ids[index])) : null,
      });
    });
  } catch (e) {
    if (e instanceof GenerationError) {
      console.warn("AI quiz generation failed", {
        reason: e.reason,
        upstreamStatus: e.upstreamStatus,
      });
      return quizResponse({ error: e.reason, message: e.message }, e.status);
    }
    const status =
      e instanceof Error &&
      ["400", "401", "404", "409", "429", "502", "503", "504"].includes(
        e.message,
      )
        ? Number(e.message)
        : 503;
    return quizResponse({ error: "quiz_request_failed" }, status);
  }
}
