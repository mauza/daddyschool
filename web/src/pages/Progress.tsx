import { useEffect, useState } from "react";
import { pb } from "../lib/pb";
import type { LessonProgress, QuizAttempt, Submission } from "../lib/types";
import { Badge, Card, EmptyState, PageHeader, Spinner } from "../components/ui";
import { fmtDate } from "./Dashboard";

export default function Progress() {
  const [loading, setLoading] = useState(true);
  const [lessons, setLessons] = useState<LessonProgress[]>([]);
  const [attempts, setAttempts] = useState<QuizAttempt[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);

  useEffect(() => {
    (async () => {
      try {
        const [lp, at, su] = await Promise.all([
          pb.collection("lesson_progress").getFullList<LessonProgress>({ sort: "-completed_at", expand: "lesson" }),
          pb.collection("quiz_attempts").getFullList<QuizAttempt>({ sort: "-created", expand: "quiz" }),
          pb.collection("submissions").getFullList<Submission>({ sort: "-created", expand: "assignment" }),
        ]);
        setLessons(lp.filter((p) => p.status === "completed"));
        setAttempts(at);
        setSubmissions(su);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) return <Spinner />;

  const title = (rec: { expand?: Record<string, { title?: string }> }, key: string) => rec.expand?.[key]?.title || key;

  return (
    <div>
      <PageHeader title="Your progress" subtitle="Everything you've covered and done." />

      <Group title="Lessons completed">
        {lessons.length === 0 ? <EmptyState>No lessons completed yet.</EmptyState> : lessons.map((p) => (
          <Card key={p.id} className="flex items-center justify-between">
            <span className="font-medium text-slate-800">{title(p, "lesson")}</span>
            <span className="flex items-center gap-3"><span className="text-sm text-slate-500">{fmtDate(p.completed_at)}</span><Badge tone="green">Done</Badge></span>
          </Card>
        ))}
      </Group>

      <Group title="Quiz results">
        {attempts.length === 0 ? <EmptyState>No quizzes taken yet.</EmptyState> : attempts.map((a) => (
          <Card key={a.id} className="flex items-center justify-between">
            <span className="font-medium text-slate-800">{title(a, "quiz")}</span>
            <span className="flex items-center gap-3"><span className="text-sm text-slate-500">{a.score}/{a.max_score}</span><Badge tone={a.passed ? "green" : "amber"}>{a.passed ? "Passed" : "Retry"}</Badge></span>
          </Card>
        ))}
      </Group>

      <Group title="Assignments submitted">
        {submissions.length === 0 ? <EmptyState>No submissions yet.</EmptyState> : submissions.map((s) => (
          <Card key={s.id} className="flex items-center justify-between">
            <span className="font-medium text-slate-800">{title(s, "assignment")}</span>
            <Badge tone={s.status === "graded" ? "green" : "indigo"}>{s.status === "graded" ? `Graded${s.grade ? ` · ${s.grade}` : ""}` : "Submitted"}</Badge>
          </Card>
        ))}
      </Group>
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-8">
      <h2 className="mb-3 text-lg font-semibold text-slate-900">{title}</h2>
      <div className="space-y-2">{children}</div>
    </section>
  );
}
