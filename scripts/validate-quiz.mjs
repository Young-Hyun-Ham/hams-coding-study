import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

async function readJson(path) {
  return JSON.parse(await readFile(new URL(path, import.meta.url), "utf8"));
}

const languages = await readJson("../db/languages.json");
const allIds = new Set();
const nonempty = (value) =>
  typeof value === "string" && value.trim().length > 0;

assert.equal(languages.length, 8);
for (const { slug, name } of languages) {
  const lessons = await readJson("../db/curricula/" + slug + ".json");
  const size = slug === "python" ? 200 : 100;
  for (let stage = 1; stage <= 6; stage++) {
    const bank = await readJson(`../db/quiz/${slug}/${stage}/quiz.data`);
    assert.equal(bank.schemaVersion, 1);
    assert.equal(bank.curriculum, slug);
    assert.equal(bank.stage, stage);
    assert.equal(bank.questions.length, size);
    const stageDays = new Set(
      lessons
        .filter((lesson) => lesson.stage === stage)
        .map((lesson) => lesson.day),
    );
    if (slug !== "python") {
      assert.equal(
        new Set(bank.questions.map((q) => JSON.stringify([q.prompt, q.code])))
          .size,
        size,
      );
      for (const id of "abcd")
        assert.equal(
          bank.questions.filter((q) => q.correctChoiceId === id).length,
          25,
        );
    }
    const covered = new Set();

    for (const item of bank.questions) {
      assert.match(item.id, new RegExp(`^${slug}-s0${stage}-q[0-9]{3}$`));
      assert(!allIds.has(item.id), `Duplicate ID ${item.id}`);
      allIds.add(item.id);
      assert(nonempty(item.prompt) && nonempty(item.explanation), item.id);
      assert(item.code === undefined || nonempty(item.code), item.id);
      assert(
        Array.isArray(item.lessonDays) && item.lessonDays.length > 0,
        item.id,
      );
      for (const day of item.lessonDays) {
        assert(stageDays.has(day), `${item.id}: invalid lesson day ${day}`);
        covered.add(day);
      }
      assert.equal(item.choices.length, 4, item.id);
      assert.deepEqual(
        new Set(item.choices.map(({ id }) => id)),
        new Set(["a", "b", "c", "d"]),
        item.id,
      );
      assert(
        item.choices.every(({ text }) => nonempty(text)),
        item.id,
      );
      assert.equal(
        new Set(item.choices.map(({ text }) => text)).size,
        4,
        item.id,
      );
      assert(
        item.choices.some(({ id }) => id === item.correctChoiceId),
        item.id,
      );
    }
    assert.deepEqual(covered, stageDays);
    console.log(
      `${name} stage ${stage}: ${size} questions, ${covered.size} lesson days`,
    );
  }
}
assert.equal(allIds.size, 5400);
console.log("Verified 5,400 unique IDs");
