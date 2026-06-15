import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { pb } from "../lib/pb";
import { useAuth } from "../lib/auth";
import type { Question, Quiz, QuizAttempt } from "../lib/types";
import { Badge, Button, Card, ErrorState, ErrorText, Spinner } from "../components/ui";

type Answer = string | string[] | boolean | undefined;

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export default function QuizPlayer() {
  const { id = "" } = useParams();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [nonce, setNonce] = useState(0);
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [startedAt, setStartedAt] = useState(() => new Date().toISOString());
  const [result, setResult] = useState<QuizAttempt | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const q = await pb.collection("quizzes").getOne<Quiz>(id);
        const pool = await pb.collection("questions").getFullList<Question>({ filter: `quiz="${id}"`, sort: "sort" });
        if (!alive) return;
        setQuiz(q);
        // Show a random subset of the pool each attempt, so retries differ.
        const n = q.questions_per_attempt;
        setQuestions(n > 0 && n < pool.length ? shuffle(pool).slice(0, n) : pool);
      } catch (e) {
        if (alive) setError((e as { message?: string })?.message || "Couldn't load this quiz.");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [id, nonce]);

  const restart = () => {
    setResult(null);
    setAnswers({});
    setStartedAt(new Date().toISOString());
    setNonce((n) => n + 1);
  };

  const setAnswer = (key: string, value: Answer) => setAnswers((a) => ({ ...a, [key]: value }));

  const allAnswered = useMemo(
    () =>
      questions.every((q) => {
        const v = answers[q.key];
        if (q.type === "multi_select") return Array.isArray(v) && v.length > 0;
        if (q.type === "true_false") return typeof v === "boolean";
        return typeof v === "string" && v.trim() !== "";
      }),
    [questions, answers],
  );

  const submit = async () => {
    if (!user) return;
    setErr("");
    setBusy(true);
    try {
      const attempt = await pb.collection("quiz_attempts").create<QuizAttempt>({
        quiz: id,
        student: user.id,
        answers,
        started_at: startedAt,
      });
      setResult(attempt);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setErr("Couldn't submit your quiz. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Spinner />;
  if (error) return <ErrorState message={error} onRetry={() => setNonce((n) => n + 1)} />;
  if (!quiz) return <Card>Quiz not found.</Card>;

  if (result) return <Results quiz={quiz} questions={questions} attempt={result} onRetry={restart} />;

  return (
    <div>
      <Link to={quiz.lesson ? `/lessons/${quiz.lesson}` : "/lessons"} className="text-sm font-medium text-indigo-600">← Back</Link>
      <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">{quiz.title}</h1>
      {quiz.description && <p className="mt-1 text-slate-500">{quiz.description}</p>}

      <div className="mt-6 space-y-4">
        {questions.map((q, i) => (
          <Card key={q.id}>
            <div className="flex gap-2 font-semibold text-slate-900">
              <span className="text-slate-400">{i + 1}.</span>
              <span>{q.prompt}</span>
            </div>
            <div className="mt-3">
              <QuestionInput question={q} value={answers[q.key]} onChange={(v) => setAnswer(q.key, v)} />
            </div>
          </Card>
        ))}
      </div>

      <div className="mt-6 flex items-center gap-3">
        <Button onClick={submit} disabled={busy || !allAnswered}>{busy ? "Submitting…" : "Submit quiz"}</Button>
        {!allAnswered && <span className="text-sm text-slate-500">Answer every question to submit.</span>}
        <ErrorText>{err}</ErrorText>
      </div>
    </div>
  );
}

function QuestionInput({ question, value, onChange }: { question: Question; value: Answer; onChange: (v: Answer) => void }) {
  if (question.type === "short_answer") {
    return (
      <input
        type="text"
        value={(value as string) || ""}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border border-slate-300 px-3 py-2.5 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
      />
    );
  }
  if (question.type === "true_false") {
    return (
      <div className="flex gap-2">
        {[true, false].map((b) => (
          <Option key={String(b)} selected={value === b} onClick={() => onChange(b)}>{b ? "True" : "False"}</Option>
        ))}
      </div>
    );
  }
  if (question.type === "multiple_choice") {
    return (
      <div className="space-y-2">
        {question.choices.map((c) => (
          <Option key={c} selected={value === c} onClick={() => onChange(c)}>{c}</Option>
        ))}
      </div>
    );
  }
  // multi_select
  const selected = Array.isArray(value) ? value : [];
  const toggle = (c: string) => onChange(selected.includes(c) ? selected.filter((x) => x !== c) : [...selected, c]);
  return (
    <div className="space-y-2">
      {question.choices.map((c) => (
        <Option key={c} selected={selected.includes(c)} onClick={() => toggle(c)}>{c}</Option>
      ))}
    </div>
  );
}

function Option({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`block w-full rounded-xl border px-4 py-2.5 text-left text-sm font-medium transition ${
        selected ? "border-indigo-500 bg-indigo-50 text-indigo-800" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
      }`}
    >
      {children}
    </button>
  );
}

function Results({ quiz, questions, attempt, onRetry }: { quiz: Quiz; questions: Question[]; attempt: QuizAttempt; onRetry: () => void }) {
  const results = attempt.answers?.results || {};
  return (
    <div>
      <Card className={attempt.passed ? "border-green-200 bg-green-50" : "border-amber-200 bg-amber-50"}>
        <div className="flex items-center justify-between">
          <div>
            <div className="text-sm font-medium text-slate-500">{quiz.title}</div>
            <div className="mt-1 text-3xl font-bold text-slate-900">{attempt.score}/{attempt.max_score}</div>
          </div>
          <Badge tone={attempt.passed ? "green" : "amber"}>{attempt.passed ? "Passed 🎉" : "Keep trying"}</Badge>
        </div>
      </Card>

      <div className="mt-6 space-y-4">
        {questions.map((q, i) => {
          const r = results[q.key];
          return (
            <Card key={q.id} className={r?.correct ? "border-green-200" : "border-red-200"}>
              <div className="flex gap-2 font-semibold text-slate-900">
                <span className="text-slate-400">{i + 1}.</span>
                <span>{q.prompt}</span>
              </div>
              <div className="mt-2 flex items-center gap-2 text-sm">
                <Badge tone={r?.correct ? "green" : "amber"}>{r?.correct ? "Correct" : "Incorrect"}</Badge>
                {q.explanation && <span className="text-slate-600">{q.explanation}</span>}
              </div>
            </Card>
          );
        })}
      </div>

      <div className="mt-6 flex gap-3">
        <Link to={quiz.lesson ? `/lessons/${quiz.lesson}` : "/lessons"}><Button variant="ghost">Back to lesson</Button></Link>
        <Button onClick={onRetry}>Try again</Button>
      </div>
    </div>
  );
}
