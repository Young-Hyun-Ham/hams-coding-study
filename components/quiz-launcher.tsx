"use client";
import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { aiStatusLabel, getCurrentUser, type SessionUser } from "./auth-query";
import { QuizModal } from "./quiz-modal";
import styles from "./quiz-modal.module.css";
import type { QuizAnswer, QuizQuestion, QuizScope } from "@/lib/quiz-types";

type Props = {
  curriculum: string;
  name: string;
  stages: { stage: number; stageName: string; days: number[] }[];
};
type Q = Omit<QuizQuestion, "stage">;
type Answer = QuizAnswer & {
  choiceId: string;
  lessonDays: number[];
  studyNote?: string;
  score?: number;
};
type Item = Q & Answer;
type SetInfo = { topic: string; id: string; createdAt: number; count: number };
type Round = {
  id: string;
  startedAt: number;
  count: number;
  score: number | null;
};
type Screen =
  "select" | "library" | "rounds" | "play" | "result" | "review" | "login";
class Failure extends Error {
  constructor(
    status: string,
    readonly detail?: string,
  ) {
    super(status);
  }
}
async function requestQuiz<T>(path: string, body?: object): Promise<T> {
  const r = await fetch(
    "/api/quiz/" + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : { cache: "no-store" },
  );
  if (!r.ok) {
    const error = await r.json().catch(() => null);
    throw new Failure(
      String(r.status),
      typeof error?.message === "string" ? error.message : undefined,
    );
  }
  return r.json();
}
function Note({ a, curriculum }: { a: Answer; curriculum: string }) {
  return (
    <article>
      <strong>{a.correct ? "정답입니다." : "오답입니다."}</strong>
      <p>{a.explanation}</p>
      <details>
        <summary>학습내용 확인</summary>
        {a.studyNote || a.explanation}
        {a.lessonDays.map((d) => (
          <a
            key={d}
            target="_blank"
            rel="noopener noreferrer"
            href={"/studies/" + curriculum + "/" + d}
          >
            관련 기초 학습 · Day {d} ↗
          </a>
        ))}
      </details>
    </article>
  );
}
function Choices({
  curriculum,
  q,
  a,
  value,
  choose,
}: {
  curriculum: string;
  q: Q;
  a?: Answer;
  value: string;
  choose?: (v: string) => void;
}) {
  return (
    <>
      <p>{q.prompt}</p>
      {q.code && <pre tabIndex={0}>{q.code}</pre>}
      <fieldset disabled={!!a}>
        <legend>답안 선택</legend>
        {q.choices.map(({ id, text }) => {
          const mine = id === value,
            right = id === a?.correctChoiceId;
          return (
            <label
              key={id}
              className={styles.card}
              data-mark={right ? "right" : a && mine ? "wrong" : undefined}
            >
              <input
                type="radio"
                name={q.id}
                checked={mine}
                onChange={() => choose?.(id)}
              />
              <b>{id.toUpperCase()}</b>
              {text}
              {a && (right || mine) && (
                <strong>
                  {mine ? "내 답 · " : ""}
                  {right ? "정답" : "오답"}
                </strong>
              )}
            </label>
          );
        })}
      </fieldset>
      {a && <Note curriculum={curriculum} a={a} />}
    </>
  );
}
export function QuizLauncher(props: Props) {
  const { data: user, refetch } = useQuery({
    queryKey: ["session-user"],
    queryFn: getCurrentUser,
    retry: false,
    refetchOnWindowFocus: "always",
  });
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const previousRef = useRef<string[]>([]);
  return (
    <>
      <button
        ref={button}
        type="button"
        className="rounded-lg border border-sky-400/50 px-3 py-2 text-sm font-semibold text-sky-200 hover:bg-sky-500/15"
        onClick={() => {
          setOpen(true);
          void refetch();
        }}
      >
        퀴즈 풀기
      </button>
      {open && (
        <Session
          key={user?.id || "guest"}
          {...props}
          logged={!!user}
          user={user}
          previousRef={previousRef}
          close={() => {
            setOpen(false);
            requestAnimationFrame(() => button.current?.focus());
          }}
        />
      )}
    </>
  );
}
function Session({
  curriculum,
  name,
  stages,
  logged,
  user,
  previousRef,
  close,
}: Props & {
  logged: boolean;
  user?: SessionUser | null;
  previousRef: { current: string[] };
  close: () => void;
}) {
  function api<T>(path: string, body?: object) {
    const scoped = path.startsWith("ai/")
      ? path +
        (path.includes("?") ? "&" : "?") +
        "curriculum=" +
        encodeURIComponent(curriculum)
      : path;
    return requestQuiz<T>(scoped, body);
  }
  const [screen, show] = useState<Screen>("select");
  const [scope, pick] = useState<QuizScope | "ai" | null>(null);
  const ai = scope === "ai";
  const aiReady =
    user?.aiEnabled &&
    user.aiChatType === "gpt" &&
    user.chatModel &&
    !user.aiError;
  const [topic, input] = useState("");
  const [sets, list] = useState<SetInfo[]>([]);
  const [next, cursor] = useState("");
  const [rounds, history] = useState<Round[]>([]);
  const [setId, selectSet] = useState("");
  const [attempt, resume] = useState("");
  const [questions, draw] = useState<Q[]>([]);
  const [index, step] = useState(0);
  const [choice, choose] = useState("");
  const [answer, grade] = useState<Answer>();
  const [items, record] = useState<Item[]>([]);
  const [wrong, filter] = useState(false);
  const [score, count] = useState(0);
  const [pending, busy] = useState("");
  const [error, warn] = useState("");
  const request = useRef("");
  const locked = useRef(false);
  const q = questions[ai ? 0 : index];
  async function run(fn: () => Promise<void>, message = "처리 중입니다.") {
    if (locked.current) return;
    locked.current = true;
    busy(message);
    warn("");
    try {
      await fn();
    } catch (e) {
      const code = e instanceof Failure ? e.message : "";
      if (code === "401") show("login");
      if (
        (e instanceof Failure && e.detail) ||
        ["400", "409", "502", "504"].includes(code)
      )
        request.current = "";
      const errors: Record<string, string> = {
        "400": name + " 학습 주제를 확인해 주세요.",
        "409":
          "요청 상태가 변경됐습니다. 내 퀴즈에서 확인하거나 다시 시도하세요.",
        "429": "요청이 많습니다. 잠시 후 다시 시도하세요.",
        "502": "AI 응답을 받지 못했습니다.",
        "504": "생성 시간이 초과됐습니다.",
        "503": "서버 설정 또는 저장소를 확인해 주세요.",
      };
      warn(
        (e instanceof Failure && e.detail) ||
          errors[code] ||
          "요청에 실패했습니다. 다시 시도해 주세요.",
      );
    } finally {
      locked.current = false;
      busy("");
    }
  }
  function reset() {
    choose("");
    grade(undefined);
    warn("");
  }
  function back() {
    reset();
    show("select");
  }
  async function load(id: string) {
    const r = await api<{
      index: number;
      score: number;
      question: Q | null;
      setId: string;
    }>("ai/attempts/" + id);
    reset();
    resume(id);
    selectSet(r.setId);
    step(r.index);
    count(r.score);
    draw(r.question ? [r.question] : []);
    show(r.question ? "play" : "result");
  }
  async function start() {
    if (ai) {
      request.current ||= crypto.randomUUID();
      const result = await api<{ attemptId?: string }>("ai/sets", {
        curriculum,
        topic,
        requestId: request.current,
      });
      if (!result.attemptId) {
        warn("생성 중입니다. 잠시 후 같은 버튼으로 상태를 확인하세요.");
        return;
      }
      await load(result.attemptId);
      request.current = "";
    } else {
      const r = await api<{ questions: Q[] }>("questions", {
        curriculum,
        scope,
        previousQuestionIds: previousRef.current,
      });
      previousRef.current = r.questions.map((x) => x.id);
      draw(r.questions);
      reset();
      step(0);
      count(0);
      record([]);
      show("play");
    }
  }
  async function library(after = "") {
    const r = await api<{ sets: SetInfo[]; next: string }>(
      "ai/sets?after=" + after,
    );
    list(after ? [...sets, ...r.sets] : r.sets);
    cursor(r.next);
    show("library");
  }
  async function review(only: boolean, id = attempt) {
    if (ai) {
      record(
        (await api<{ items: Item[] }>("ai/attempts/" + id + "/review")).items,
      );
      resume(id);
    }
    filter(only);
    show("review");
  }
  const titles = {
    select: name + " 퀴즈 범위 선택",
    login: "로그인이 필요합니다",
    library: "내 퀴즈",
    rounds: "풀이 회차",
    play:
      (ai ? "AI 생성" : scope === "random" ? "학습내용랜덤" : scope + "단계") +
      " · " +
      (index + 1) +
      "/10",
    review: wrong ? "오답만 보기" : "전체 검토",
    result: "퀴즈 결과",
  };
  const options = [
    ...stages.map((s) => ({
      id: s.stage as QuizScope | "ai",
      label: s.stage + "단계 · " + s.stageName,
      desc: "Day " + s.days[0] + "~" + s.days.at(-1),
    })),
    {
      id: "random" as const,
      label: "학습내용랜덤",
      desc: "이용 가능한 단계에서 10문항",
    },
    {
      id: "ai" as const,
      label: "GPT 주제별 퀴즈",
      desc: "원하는 주제로 만들기",
    },
  ];
  return (
    <QuizModal title={titles[screen]} onClose={close}>
      <fieldset disabled={!!pending}>
        {screen === "select" && (
          <>
            <fieldset className={styles.grid}>
              <legend>출제 범위</legend>
              {options.map((o) => (
                <label
                  key={o.id}
                  className={
                    styles.card +
                    " " +
                    (typeof o.id === "string" ? styles.wide : "")
                  }
                >
                  <input
                    type="radio"
                    name="scope"
                    checked={scope === o.id}
                    onChange={() => {
                      pick(o.id);
                      warn("");
                    }}
                  />
                  <strong>{o.label}</strong>
                  <small>
                    {o.desc}
                    {!logged && (o.id === "ai" || Number(o.id) >= 5)
                      ? " · 로그인"
                      : ""}
                  </small>
                </label>
              ))}
            </fieldset>
            {ai && !logged ? (
              <a href="/login">GPT 퀴즈는 로그인 후 이용할 수 있습니다 →</a>
            ) : (
              <>
                {ai && (
                  <>
                    <label className={styles.topic}>
                      퀴즈 주제
                      <input
                        maxLength={200}
                        placeholder={
                          curriculum === "python"
                            ? "키워드 전용 인자 퀴즈"
                            : name + "에서 연습할 주제를 입력하세요"
                        }
                        value={topic}
                        onChange={(e) => {
                          input(e.target.value);
                          request.current = "";
                        }}
                      />
                    </label>
                    <small>
                      {user && (
                        <strong>
                          {aiStatusLabel(user)}
                          {user.aiEnabled &&
                            user.aiChatType &&
                            ` · ${user.aiChatType.toUpperCase()}`}
                          {user.aiEnabled &&
                            user.chatModel &&
                            ` · ${user.chatModel}`}
                        </strong>
                      )}
                      {!aiReady && (
                        <span role="status" className="mt-1 block">
                          {user?.aiError ||
                            "회원정보에서 GPT 모델과 API 키를 등록하세요."}
                        </span>
                      )}
                    </small>
                    <a
                      href={
                        user?.aiLoginRequired
                          ? "/api/sso/login"
                          : "/api/auth/profile"
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {user?.aiLoginRequired
                        ? "HAMS 다시 로그인 ↗"
                        : "HAMS 회원정보에서 GPT 설정 ↗"}
                    </a>
                    <small>
                      입력한 주제는 HAMS를 통해 OpenAI로 전송되며 개인 API 사용
                      요금이 발생할 수 있습니다. 민감정보는 입력하지 마세요.
                    </small>
                  </>
                )}
                <footer>
                  {ai && (
                    <button type="button" onClick={() => run(() => library())}>
                      내 퀴즈 보기
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!scope || (ai && (!topic.trim() || !aiReady))}
                    onClick={() =>
                      run(
                        start,
                        ai
                          ? "생성 및 저장 중입니다. 닫아도 내 퀴즈에 저장될 수 있습니다."
                          : undefined,
                      )
                    }
                  >
                    {ai ? "GPT 10문항 생성 후 시작" : "시작"}
                  </button>
                </footer>
              </>
            )}
          </>
        )}
        {screen === "login" && (
          <a href="/login">{ai ? "GPT 퀴즈" : "5·6단계"} 로그인하기</a>
        )}
        {screen === "library" && (
          <>
            {!sets.length && "저장된 퀴즈가 없습니다."}
            {sets.map((s) => (
              <button
                type="button"
                key={s.id}
                onClick={() =>
                  run(async () => {
                    history(
                      (
                        await api<{ attempts: Round[] }>(
                          "ai/attempts?setId=" + s.id,
                        )
                      ).attempts,
                    );
                    selectSet(s.id);
                    input(s.topic);
                    request.current = "";
                    show("rounds");
                  })
                }
              >
                {s.topic} · {s.count}문항 ·{" "}
                {new Date(s.createdAt).toLocaleDateString()}
              </button>
            ))}
            {next && (
              <button type="button" onClick={() => run(() => library(next))}>
                더 보기
              </button>
            )}
          </>
        )}
        {screen === "rounds" && (
          <>
            <strong>{topic}</strong>
            {rounds.map((r) => (
              <button
                type="button"
                key={r.id}
                onClick={() =>
                  run(() =>
                    r.score === null ? load(r.id) : review(false, r.id),
                  )
                }
              >
                {new Date(r.startedAt).toLocaleString()} ·{" "}
                {r.score === null
                  ? r.count + "/10 이어 풀기"
                  : r.score + "/10 정답 · 검토"}
              </button>
            ))}
          </>
        )}
        {screen === "play" && q && (
          <>
            <Choices
              curriculum={curriculum}
              q={q}
              a={answer}
              value={choice}
              choose={choose}
            />
            <footer>
              {answer ? (
                <button
                  type="button"
                  onClick={() =>
                    run(async () => {
                      if (index === 9) show("result");
                      else if (ai) await load(attempt);
                      else {
                        reset();
                        step(index + 1);
                      }
                    })
                  }
                >
                  {index === 9 ? "결과 보기" : "다음 문항"}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!choice}
                  onClick={() =>
                    run(async () => {
                      const a = await api<Answer>(
                        ai ? "ai/attempts/" + attempt + "/answers" : "answers",
                        {
                          ...(!ai ? { curriculum } : {}),
                          questionId: q.id,
                          choiceId: choice,
                        },
                      );
                      const result = { ...a, choiceId: choice };
                      grade(result);
                      count(a.score ?? score + Number(a.correct));
                      if (!ai) record([...items, { ...q, ...result }]);
                    })
                  }
                >
                  정답 확인
                </button>
              )}
            </footer>
          </>
        )}
        {(screen === "result" || screen === "review") && (
          <>
            <strong>
              10문항 중{" "}
              {screen === "review"
                ? items.filter((x) => x.correct).length
                : score}
              문항 정답
            </strong>
            <footer>
              {[false, true].map((f) => (
                <button
                  key={String(f)}
                  type="button"
                  onClick={() => run(() => review(f))}
                >
                  {f ? "오답만 보기" : "전체 검토"}
                </button>
              ))}
            </footer>
            {screen === "review" && (
              <>
                {wrong && items.every((x) => x.correct) && "모두 맞혔습니다!"}
                {items.map((x, i) =>
                  wrong && x.correct ? null : (
                    <article key={x.id}>
                      <strong>
                        {i + 1}번 · {ai ? "AI 생성 · " : ""}
                        {x.id}
                      </strong>
                      <Choices
                        curriculum={curriculum}
                        q={x}
                        a={x}
                        value={x.choiceId}
                      />
                    </article>
                  ),
                )}
              </>
            )}
            <footer>
              {ai && (
                <button type="button" onClick={back}>
                  새 문제 생성
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  run(async () => {
                    if (!ai) return start();
                    request.current ||= crypto.randomUUID();
                    const r = await api<{ attemptId: string }>("ai/attempts", {
                      setId,
                      requestId: request.current,
                    });
                    await load(r.attemptId);
                    request.current = "";
                  })
                }
              >
                {ai ? "같은 문제 다시 풀기" : "다시 풀기"}
              </button>
            </footer>
          </>
        )}
        {screen !== "select" && screen !== "play" && (
          <footer>
            {ai && screen !== "library" && screen !== "login" && (
              <button type="button" onClick={() => run(() => library())}>
                내 퀴즈 보기
              </button>
            )}
            <button type="button" onClick={back}>
              범위 다시 선택
            </button>
          </footer>
        )}
      </fieldset>
      {pending && <p role="status">{pending}</p>}
      {error && <p role="alert">{error}</p>}
    </QuizModal>
  );
}
