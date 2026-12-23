import assert from "node:assert/strict";
import ts from "typescript";
import { readFileSync } from "node:fs";
import * as fs from "node:fs/promises";
import * as path from "node:path";

function load(file, deps = {}) {
  const out = {};
  const js = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
    },
  }).outputText;
  new Function("exports", "require", js)(out, (key) => deps[key]);
  return out;
}

const courses = JSON.parse(readFileSync("db/languages.json", "utf8"));
let logged = false;
const bank = load("lib/quiz-data.ts", {
  "node:fs/promises": fs,
  "node:path": path,
  "./study-data": {
    getLanguage: (slug) => courses.find((x) => x.slug === slug),
  },
  "@hams-fam/sso-client/core": {
    getSsoUserFromRequest: () => (logged ? { id: "test" } : null),
  },
});
const routes = {};
for (const name of ["questions", "answers"]) {
  routes[name] = load("app/api/quiz/" + name + "/route.ts", {
    "@/lib/quiz-data": bank,
    "@/lib/quiz-types": load("lib/quiz-types.ts"),
  }).POST;
}
async function post(route, body, status = 200) {
  const res = await routes[route](
    new Request("http://localhost/", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  );
  assert.equal(res.status, status, JSON.stringify(body));
  return res.json();
}

for (const { slug: curriculum } of courses) {
  for (const scope of [1, 2, 3, 4, 5, 6, "random"]) {
    logged = false;
    if (scope === 5 || scope === 6) {
      await post("questions", { curriculum, scope }, 401);
      logged = true;
    }
    const { questions } = await post("questions", { curriculum, scope });
    const ids = questions.map((q) => q.id);
    assert.equal(new Set(ids).size, 10);
    for (const q of questions) {
      assert.equal(bank.questionStage(curriculum, q.id), q.stage);
      assert(scope === "random" ? q.stage <= 4 : q.stage === scope);
      assert(!("correctChoiceId" in q || "explanation" in q));
    }
    const next = await post("questions", {
      curriculum,
      scope,
      previousQuestionIds: ids,
    });
    assert(next.questions.every((q) => !ids.includes(q.id)));
    const body = { curriculum, questionId: ids[0], choiceId: "a" };
    const result = await post("answers", body);
    assert(result.lessonDays.length && result.explanation);
    assert(
      (await post("answers", { ...body, choiceId: result.correctChoiceId }))
        .correct,
    );
    await post(
      "answers",
      { ...body, curriculum: curriculum === "python" ? "java" : "python" },
      400,
    );
    if (logged) {
      logged = false;
      await post("answers", body, 401);
    }
  }
}
console.log(
  "Verified draw, retry, grading, login and course isolation for 8 courses",
);
