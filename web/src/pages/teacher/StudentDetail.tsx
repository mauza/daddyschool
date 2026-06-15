import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { pb, fileURL, getFileToken } from "../../lib/pb";
import type { LessonProgress, QuizAttempt, Submission, UserRecord } from "../../lib/types";
import { Badge, Button, Card, ErrorState, Spinner } from "../../components/ui";
import { fmtDate } from "../Dashboard";

export default function StudentDetail() {
  const { id = "" } = useParams();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [nonce, setNonce] = useState(0);
  const [student, setStudent] = useState<UserRecord | null>(null);
  const [subs, setSubs] = useState<Submission[]>([]);
  const [progress, setProgress] = useState<LessonProgress[]>([]);
  const [attempts, setAttempts] = useState<QuizAttempt[]>([]);
  const [fileToken, setFileToken] = useState("");

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const f = `student = "${id}"`;
        const [u, s, p, a, tok] = await Promise.all([
          pb.collection("users").getOne<UserRecord>(id),
          pb.collection("submissions").getFullList<Submission>({ filter: f, sort: "-created", expand: "assignment" }),
          pb.collection("lesson_progress").getFullList<LessonProgress>({ filter: f, expand: "lesson" }),
          pb.collection("quiz_attempts").getFullList<QuizAttempt>({ filter: f, sort: "-created", expand: "quiz" }),
          getFileToken().catch(() => ""),
        ]);
        if (!alive) return;
        setStudent(u);
        setSubs(s);
        setProgress(p);
        setAttempts(a);
        setFileToken(tok);
      } catch (e) {
        if (alive) setError((e as { message?: string })?.message || "Couldn't load this student.");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [id, nonce]);

  const onGraded = (saved: Submission) => setSubs((cur) => cur.map((s) => (s.id === saved.id ? saved : s)));

  if (loading) return <Spinner />;
  if (error) return <ErrorState message={error} onRetry={() => setNonce((n) => n + 1)} />;
  if (!student) return <Card>Student not found.</Card>;

  const completed = progress.filter((p) => p.status === "completed").length;
  const title = (rec: { expand?: Record<string, { title?: string }> }, k: string) => rec.expand?.[k]?.title || k;

  return (
    <div>
      <Link to="/" className="text-sm font-medium text-indigo-600">← Students</Link>
      <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">{student.name || "(no name)"}</h1>
      <div className="mt-1 flex gap-4 text-sm text-slate-500">
        <span>{completed} lessons completed</span>
        <span>{attempts.length} quizzes taken</span>
        <span>{subs.length} submissions</span>
      </div>

      <h2 className="mt-8 mb-3 text-lg font-semibold text-slate-900">Submissions to review</h2>
      {subs.length === 0 ? (
        <Card className="text-slate-500">No submissions yet.</Card>
      ) : (
        <div className="space-y-3">
          {subs.map((s) => (
            <SubmissionCard key={s.id} sub={s} title={title(s, "assignment")} token={fileToken} onGraded={onGraded} />
          ))}
        </div>
      )}

      <h2 className="mt-8 mb-3 text-lg font-semibold text-slate-900">Quiz results</h2>
      {attempts.length === 0 ? (
        <Card className="text-slate-500">No quizzes taken yet.</Card>
      ) : (
        <div className="space-y-2">
          {attempts.map((a) => (
            <Card key={a.id} className="flex items-center justify-between">
              <span className="font-medium text-slate-800">{title(a, "quiz")}</span>
              <span className="flex items-center gap-3">
                <span className="text-sm text-slate-500">{a.score}/{a.max_score}</span>
                <Badge tone={a.passed ? "green" : "amber"}>{a.passed ? "Passed" : "Retry"}</Badge>
              </span>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function SubmissionCard({ sub, title, token, onGraded }: { sub: Submission; title: string; token: string; onGraded: (s: Submission) => void }) {
  const [grade, setGrade] = useState(sub.grade || "");
  const [feedback, setFeedback] = useState(sub.feedback || "");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      const saved = await pb.collection("submissions").update<Submission>(sub.id, {
        grade,
        feedback,
        status: "graded",
      });
      onGraded(saved);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <div className="flex items-center justify-between">
        <span className="font-semibold text-slate-900">{title}</span>
        <Badge tone={sub.status === "graded" ? "green" : "amber"}>{sub.status === "graded" ? "Graded" : "Submitted"}</Badge>
      </div>
      {sub.submitted_at && <div className="mt-1 text-xs text-slate-400">Submitted {fmtDate(sub.submitted_at)}</div>}
      {sub.content && <p className="mt-3 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{sub.content}</p>}
      {sub.attachments?.length > 0 && (
        <ul className="mt-2 space-y-1 text-sm">
          {sub.attachments.map((f) => (
            <li key={f}><a className="text-indigo-600 underline" href={fileURL(sub, f, token)} target="_blank" rel="noreferrer">{f}</a></li>
          ))}
        </ul>
      )}
      <div className="mt-4 grid gap-3 sm:grid-cols-[8rem_1fr]">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600">Grade</span>
          <input value={grade} onChange={(e) => setGrade(e.target.value)} placeholder="A, 9/10…"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500" />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600">Feedback</span>
          <textarea value={feedback} onChange={(e) => setFeedback(e.target.value)} rows={2}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500" />
        </label>
      </div>
      <div className="mt-3">
        <Button onClick={save} disabled={busy}>{busy ? "Saving…" : sub.status === "graded" ? "Update grade" : "Save grade"}</Button>
      </div>
    </Card>
  );
}
