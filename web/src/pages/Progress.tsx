import type { ReactNode } from "react";
import { pb } from "../lib/pb";
import { useAsync } from "../lib/useAsync";
import type { LessonProgress, QuizAttempt, Submission } from "../lib/types";
import { Badge, Card, EmptyState, Loader, PageHeader } from "../components/ui";
import { fmtDate } from "./Dashboard";

export default function Progress() {
  const q = useAsync(async () => {
    const [lp, at, su] = await Promise.all([
      pb.collection("lesson_progress").getFullList<LessonProgress>({ sort: "-completed_at", expand: "lesson" }),
      pb.collection("quiz_attempts").getFullList<QuizAttempt>({ sort: "-started_at", expand: "quiz" }),
      pb.collection("submissions").getFullList<Submission>({ sort: "-submitted_at", expand: "assignment" }),
    ]);
    // Keep only the best attempt per quiz (highest score; a pass wins ties).
    const best = new Map<string, QuizAttempt>();
    for (const a of at) {
      const cur = best.get(a.quiz);
      if (!cur || a.score > cur.score || (a.score === cur.score && a.passed && !cur.passed)) best.set(a.quiz, a);
    }
    return {
      lessons: lp.filter((p) => p.status === "completed"),
      attempts: [...best.values()],
      submissions: su,
    };
  });

  if (!q.data) return <Loader loading={q.loading} error={q.error} onRetry={q.reload} />;
  const { lessons, attempts, submissions } = q.data;
  const title = (rec: { expand?: Record<string, { title?: string }> }, key: string) => rec.expand?.[key]?.title || key;

  return (
    <div>
      <PageHeader title="Academic record" subtitle="A summary of your completed coursework and assessments." />

      <Group title="Lessons completed">
        {lessons.length === 0 ? <EmptyState>No lessons completed yet.</EmptyState> : lessons.map((p) => (
          <Card key={p.id} className="flex items-center justify-between">
            <span className="font-medium text-slate-800">{title(p, "lesson")}</span>
            <span className="flex items-center gap-3"><span className="text-sm text-slate-500">{fmtDate(p.completed_at)}</span><Badge tone="green">Completed</Badge></span>
          </Card>
        ))}
      </Group>

      <Group title="Best quiz scores">
        {attempts.length === 0 ? <EmptyState>No quizzes taken yet.</EmptyState> : attempts.map((a) => (
          <Card key={a.id} className="flex items-center justify-between">
            <span className="font-medium text-slate-800">{title(a, "quiz")}</span>
            <span className="flex items-center gap-3"><span className="text-sm text-slate-500">{a.score}/{a.max_score}</span><Badge tone={a.passed ? "green" : "amber"}>{a.passed ? "Passed" : "Not yet passed"}</Badge></span>
          </Card>
        ))}
      </Group>

      <Group title="Assignments submitted">
        {submissions.length === 0 ? <EmptyState>No submissions yet.</EmptyState> : submissions.map((s) => (
          <Card key={s.id} className="flex items-center justify-between">
            <span className="font-medium text-slate-800">{title(s, "assignment")}</span>
            <Badge tone={s.status === "graded" ? "green" : "ink"}>{s.status === "graded" ? `Graded${s.grade ? ` · ${s.grade}` : ""}` : "Submitted"}</Badge>
          </Card>
        ))}
      </Group>
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-8">
      <h2 className="mb-3 border-b border-slate-200/60 pb-2 text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">{title}</h2>
      <div className="space-y-2">{children}</div>
    </section>
  );
}
