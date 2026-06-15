import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { pb, fileURL } from "../lib/pb";
import { useAuth } from "../lib/auth";
import type { Lesson, LessonProgress, Quiz } from "../lib/types";
import { Badge, Button, Card, ErrorState, Spinner } from "../components/ui";

export default function LessonView() {
  const { id = "" } = useParams();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [nonce, setNonce] = useState(0);
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [progress, setProgress] = useState<LessonProgress | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const l = await pb.collection("lessons").getOne<Lesson>(id);
        const [q, p] = await Promise.all([
          pb.collection("quizzes").getFirstListItem<Quiz>(`lesson="${id}"`).catch(() => null),
          pb.collection("lesson_progress").getFirstListItem<LessonProgress>(`lesson="${id}"`).catch(() => null),
        ]);
        if (!alive) return;
        setLesson(l);
        setQuiz(q);
        setProgress(p);
      } catch (e) {
        if (alive) setError((e as { message?: string })?.message || "Couldn't load this lesson.");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [id, nonce]);

  const markDone = async () => {
    if (!user) return;
    setSaving(true);
    try {
      const data = { student: user.id, lesson: id, status: "completed", completed_at: new Date().toISOString() };
      const saved = progress
        ? await pb.collection("lesson_progress").update<LessonProgress>(progress.id, data)
        : await pb.collection("lesson_progress").create<LessonProgress>(data);
      setProgress(saved);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Spinner />;
  if (error) return <ErrorState message={error} onRetry={() => setNonce((n) => n + 1)} />;
  if (!lesson) return <Card>Lesson not found.</Card>;

  const done = progress?.status === "completed";

  return (
    <article>
      <Link to="/lessons" className="text-sm font-medium text-ink-600 hover:text-ink-700">← Lessons</Link>
      <div className="mt-3 flex items-start justify-between gap-4">
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink-900">{lesson.title}</h1>
        {done && <Badge tone="green">Completed</Badge>}
      </div>

      <Card className="mt-5">
        <div className="md">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{lesson.body || "_No content yet._"}</ReactMarkdown>
        </div>
        {lesson.attachments?.length > 0 && (
          <div className="mt-5 border-t border-slate-100 pt-4">
            <div className="mb-2 text-sm font-semibold text-slate-700">Attachments</div>
            <ul className="space-y-1">
              {lesson.attachments.map((f) => (
                <li key={f}>
                  <a className="text-ink-600 underline" href={fileURL(lesson, f)} target="_blank" rel="noreferrer">{f}</a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Button onClick={markDone} disabled={saving || done} variant={done ? "subtle" : "primary"}>
          {done ? "Completed" : saving ? "Saving…" : "Mark as complete"}
        </Button>
        {quiz && (
          <Link to={`/quizzes/${quiz.id}`}>
            <Button variant="ghost">Begin assessment →</Button>
          </Link>
        )}
      </div>
    </article>
  );
}
