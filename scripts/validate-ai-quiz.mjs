import assert from "node:assert/strict";
import ts from "typescript";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";

// Load server modules against isolated Firestore and AI doubles.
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
const validation = load("lib/ai-quiz-validation.ts");
const data = new Map();
let calls = 0,
  serial = 0,
  user = "one";
function doc(id, path) {
  return {
    id,
    path,
    collection: (name) => collection(path + "/" + name),
    get: async () => ({ data: () => data.get(path), exists: data.has(path) }),
  };
}
function collection(path) {
  return {
    doc: (id = String(++serial).padStart(20, "0")) => doc(id, path + "/" + id),
  };
}
const db = {
  collection,
  runTransaction: async (fn) => {
    const changes = new Map();
    const put = (ref, value) => changes.set(ref.path, value);
    const result = await fn({
      get: (r) => r.get(),
      create: put,
      set: put,
      update: (r, v) => put(r, { ...data.get(r.path), ...v }),
    });
    changes.forEach((v, k) => data.set(k, v));
    return result;
  },
};
const sample = Array.from({ length: 10 }, (_, i) => ({
  kind: validation.kinds[i % 3],
  prompt: "문제" + i,
  choices: ["가", "나", "다", "라"],
  correctChoiceId: "a",
  explanation: "해설",
  concept: "개념",
  example: "예시",
  caution: "주의",
}));
for (const bad of [
  { choices: ["a", "a", "b", "c"] },
  { correctChoiceId: "e" },
  { prompt: "문제1" },
  { concept: "" },
])
  assert.throws(() =>
    validation.validateQuiz([{ ...sample[0], ...bad }, ...sample.slice(1)]),
  );
assert.throws(() => validation.validateQuiz(sample.slice(1)));

let token = "stub-token";
const identity = {
  aiEnabled: true,
  aiChatType: "gpt",
  chatModel: "gpt-test",
  provider: "hams",
};
const sessionIdentity = () => (user ? { ...identity, id: user } : null);
const core = {
  getSsoUserFromRequest: sessionIdentity,
  getSsoAccessTokenFromRequest: () => token,
  getSsoServerUrl: () => "https://oauth.example",
};
const deps = {
  "@hams-fam/sso-client/core": core,
  "./ai-quiz-validation": validation,
};
const sessions = load("lib/session-user.ts", deps);
const provider = load("lib/quiz-provider.ts", deps);
const originalFetch = globalThis.fetch;
let expectedCourse = "python";
let upstreamError = null;
globalThis.fetch = async (url, opts) => {
  calls++;
  assert.equal(String(url), "https://oauth.example/api/sso/ai/generate");
  assert.equal(opts.headers.Authorization, "Bearer stub-token");
  assert.equal(opts.redirect, "error");
  assert(!opts.body.includes("stub-token"));
  const request = JSON.parse(opts.body);
  assert(
    request.instructions.includes(
      languages.find((l) => l.slug === expectedCourse).name,
    ),
  );
  assert.equal(
    request.schemaName,
    expectedCourse.replaceAll("-", "_") + "_quiz",
  );
  assert.equal(request.model, "gpt-test");
  assert.equal(request.schema.additionalProperties, false);
  assert.equal(
    request.schema.properties.questions.items.additionalProperties,
    false,
  );
  assert.deepEqual(JSON.parse(request.prompt), { topic: "키워드 전용 인자" });
  assert(!("userId" in request || "apiKey" in request));
  if (upstreamError)
    return Response.json(
      { error: upstreamError, message: "private-detail" },
      { status: 401 },
    );
  return Response.json({
    ok: true,
    model: request.model,
    provider: "gpt",
    output: JSON.stringify({ questions: sample }),
  });
};
const { handleQuiz } = load("lib/ai-quiz-store.ts", {
  "node:crypto": await import("node:crypto"),
  "./quiz-data": {
    quizUser: sessionIdentity,
    quizResponse: (body, status = 200) => ({ body, status }),
  },
  "./firebase-admin": { getFirebaseAdminDb: () => db },
  "./study-data": {
    getCurriculum: () => [],
    getLanguage: (slug) => languages.find((x) => x.slug === slug),
  },
  "./session-user": sessions,
  "./quiz-provider": provider,
  "./ai-quiz-validation": validation,
});
async function call(path, body, status = 200) {
  const result = await handleQuiz(
    new Request(
      "http://localhost/" + path,
      body
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }
        : {},
    ),
    { params: { path: path.split("?")[0].split("/") } },
  );
  assert.equal(result.status, status, path);
  return result.body;
}
const languages = JSON.parse(readFileSync("db/languages.json", "utf8"));
const input = {
  curriculum: "python",
  topic: "키워드 전용 인자",
  requestId: randomUUID(),
};
async function me() {
  const response = await sessions.sessionResponse(
    new Request("http://localhost/api/auth/me"),
  );
  assert.match(response.headers.get("cache-control"), /no-store/);
  const raw = await response.text();
  assert(!raw.includes("test-only"));
  return JSON.parse(raw).user;
}

const session = await me();
assert(!("apiKey" in session));
assert(!JSON.stringify(session).includes(token));
assert.equal(session.aiError, null);
identity.aiEnabled = false;
assert.match((await me()).aiError, /활성화/);
await call("sets", input, 403);
identity.aiEnabled = true;
identity.aiChatType = "other";
assert.match((await me()).aiError, /GPT만/);
await call("sets", input, 422);
identity.aiChatType = "gpt";
token = null;
assert.equal((await me()).aiLoginRequired, true);
await call("sets", input, 401);
token = "stub-token";
assert.equal(calls, 0);
const ids = await call("sets", {
  ...input,
  apiKey: "ignore",
  model: "ignore",
  userId: "two",
});
assert(
  !JSON.stringify(
    [...data].filter(([key]) => !key.startsWith("users/")),
  ).includes("stub-token"),
);

assert.deepEqual(await call("sets", input), ids);
assert.equal(calls, 1);
identity.aiChatType = "other";
token = null;
const route = "attempts/" + ids.attemptId;
user = "";
await call(route, null, 401);
user = "two";
await call(route, null, 404);
user = "one";
await call(route + "/review", null, 409);
for (let i = 0; i < 10; i++) {
  const current = await call(route);
  assert.equal(current.index, i);
  assert.deepEqual(Object.keys(current.question).sort(), [
    "choices",
    "code",
    "id",
    "prompt",
  ]);
  const answer = {
    questionId: current.question.id,
    choiceId: i < 8 ? "a" : "b",
  };
  const result = await call(route + "/answers", answer);
  assert.deepEqual(await call(route + "/answers", answer), result);
  await call(route + "/answers", { ...answer, choiceId: "c" }, 409);
}
assert.equal((await call(route)).score, 8);
assert.equal(
  (await call(route + "/review")).items.filter((q) => !q.correct).length,
  2,
);
const replay = { setId: ids.setId, requestId: randomUUID() };
const second = await call("attempts", replay);
assert.notEqual(second.attemptId, ids.attemptId);
assert.deepEqual(await call("attempts", replay), second);
assert.equal(calls, 1);
console.log("AI quiz validation, ownership, replay and grading passed");

identity.aiChatType = "gpt";
token = "stub-token";
for (const [code, status] of [
  ["openai_generation_failed", 403],
  ["invalid_service_access_token", 401],
]) {
  upstreamError = code;
  const result = await call(
    "sets",
    { ...input, requestId: randomUUID() },
    status,
  );
  assert(!JSON.stringify(result).includes("private-detail"));
}
upstreamError = null;
for (const { slug } of languages.slice(1)) {
  expectedCourse = slug;
  const other = await call("sets", { ...input, curriculum: slug });
  assert.notEqual(other.setId, ids.setId);
  assert.equal(
    data.get(
      "hcsUserProgress/one/quizCourses/" + slug + "/quizSets/" + other.setId,
    ).curriculum,
    slug,
  );
  await call("attempts/" + other.attemptId, null, 404);
  assert.equal(
    (await call("attempts/" + other.attemptId + "?curriculum=" + slug)).question
      .id,
    "q1",
  );
}
await call("sets", { ...input, curriculum: "../unknown" }, 400);
globalThis.fetch = originalFetch;
console.log(
  "GPT-only SSO generation, token isolation and saved quiz access passed",
);
