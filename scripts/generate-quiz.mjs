import assert from "node:assert/strict";
import { readFile, mkdir, writeFile } from "node:fs/promises";
for (const { name, slug } of JSON.parse(
  await readFile("db/languages.json", "utf8"),
)) {
  if (slug === "python") continue;
  const lessons = JSON.parse(
    await readFile(`db/curricula/${slug}.json`, "utf8"),
  );
  const { default: topics } = await import(`./quiz/${slug}.mjs`);
  assert.equal(topics.length, 52, slug);
  let seed = slug.length + 23;
  function shuffle(input) {
    const a = [...input];
    for (let i = a.length - 1; i > 0; i--) {
      seed = (seed * 16807) % 2147483647;
      const j = seed % (i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  for (let stage = 1; stage <= 6; stage++) {
    const pool =
      stage < 5
        ? topics.slice((stage - 1) * 10, stage * 10)
        : stage === 5
          ? topics.slice(40)
          : topics;
    const positions = shuffle(Array.from({ length: 100 }, (_, i) => i % 4));
    const questions = positions.map((pos, i) => {
      const j = i % pool.length;
      const day =
        stage === 6
          ? 101 + (i % 60)
          : stage === 5
            ? 41 + j * 5 + (Math.floor(i / 12) % 5)
            : (stage - 1) * 10 + j + 1;
      const variant =
        stage === 6
          ? 2 + ((i + Math.floor(i / 52)) % 8)
          : Math.floor(i / pool.length);
      const [title, rule, source, result] = pool[j];
      const n = 4 + ((i * 7 + variant * 3 + stage) % 15);
      const m = n + 3,
        delta = ((j % 5) + 1) * (j % 2 ? 1 : -1);
      const a = result(n),
        b = result(m);
      assert.ok(
        Number.isSafeInteger(a) && Number.isSafeInteger(b),
        slug + title,
      );
      let explanation = `${title} — ${rule}.`;
      let prompt, options, code;
      const numeric = (x) => [
        x,
        ...shuffle([x + 1, x - 1, x + 2, x + 3, x + 5]).slice(0, 3),
      ];
      const pair = (x, y) => `${x} → ${y}`;
      if (variant < 2) {
        prompt = variant
          ? `${name}에서 ‘${title}’에 대한 설명으로 맞는 것은?`
          : `다음 설명에 맞는 ${name} 개념은? ${rule}.`;
        options = [
          pool[j],
          ...shuffle(pool.filter((t) => t !== pool[j])).slice(0, 3),
        ].map((row) => row[variant]);
      } else {
        const hint = {
          react: "주석이 없으면 처음 렌더링된 숫자를 읽는다.",
          kotlin: "타입은 파일 범위에 선언하고 필요시 suspend 문맥을 사용한다.",
          c: "헤더는 포함되며 메모리 및 파일 작업은 성공한다.",
          java: "Java 17 이상, 필요한 import와 예외 처리는 생략했다.",
          csharp: "필요한 using 지시문은 생략했다.",
          "python-langgraph": "필요한 import와 비동기 실행 문맥은 갖춰져 있다.",
          javascript: "예제에 필요한 런타임 환경에서 실행한다.",
        }[slug];
        code =
          (slug === "python-langgraph" ? "# " : "// ") + hint + "\n" + source;
        explanation += ` ${pair(n, a)}, ${pair(m, b)} (입력 n → 결과).`;
        const inputs = shuffle([n, n + 1, n + 2, m]);
        const pairs = inputs.map((x) => pair(x, result(x)));
        switch (variant) {
          case 2:
            prompt = `n이 ${n}일 때 결과는?`;
            options = numeric(a);
            break;
          case 3: {
            const others = Array.from({ length: 20 }, (_, k) => k + 3).filter(
              (k) => result(k) !== a,
            );
            if (others.length >= 3) {
              prompt = `결과가 ${a}일 때 가능한 n은?`;
              options = [n, ...shuffle(others).slice(0, 3)];
              break;
            }
            prompt = `n이 ${m}일 때 결과는?`;
            options = numeric(b);
            break;
          }
          case 4:
          case 5: {
            const wrong = variant === 5;
            prompt = `입력 n → 기대 결과 중 ${wrong ? "수정해야 하는" : "올바른"} 테스트는?`;
            options = inputs.map((x, k) =>
              pair(x, result(x) + ((k === 0) === wrong ? k + 1 : 0)),
            );
            explanation += ` 올바른 대응은 ${pairs.join(", ")}이다.`;
            break;
          }
          case 6:
            prompt = `n에 ${n}, ${m}을 각각 넣어 실행한 결과를 순서대로 고르면?`;
            options = [
              `${a}, ${b}`,
              `${a + 1}, ${b}`,
              `${a}, ${b - 1}`,
              `${a - 1}, ${b + 1}`,
            ];
            break;
          case 7:
            prompt = `n을 ${n}에서 ${m}으로 바꿀 때 결과의 변화량(변경 후 − 변경 전)은?`;
            options = numeric(b - a);
            explanation += ` ${b} − ${a} = ${b - a}.`;
            break;
          case 8:
            prompt = `n이 ${n}일 때 결과를 ${a + delta}로 예상했다. 실제 결과에서 예상값을 뺀 값은?`;
            options = numeric(-delta);
            explanation += ` ${a} − (${a + delta}) = ${-delta}.`;
            break;
          case 9:
            prompt = `n이 ${n}일 때와 ${m}일 때의 결과를 숫자로 더하면?`;
            options = numeric(a + b);
            explanation += ` ${a} + ${b} = ${a + b}.`;
            break;
        }
        if (stage === 6)
          prompt = `[${lessons[day - 1].title}] ${name} 모듈을 테스트한다. ${prompt}`;
      }
      const answers = options.map(String);
      const [right, ...rest] = answers;
      const texts = shuffle(rest);
      texts.splice(pos, 0, right);
      return {
        id: `${slug}-s0${stage}-q${String(i + 1).padStart(3, "0")}`,
        lessonDays: [day],
        prompt,
        code,
        choices: texts.map((text, k) => ({ id: "abcd"[k], text })),
        correctChoiceId: "abcd"[pos],
        explanation,
      };
    });
    const dir = `db/quiz/${slug}/${stage}`;
    await mkdir(dir, { recursive: true });
    await writeFile(
      `${dir}/quiz.data`,
      JSON.stringify(
        { schemaVersion: 1, curriculum: slug, stage, questions },
        null,
        2,
      ) + "\n",
    );
  }
}
