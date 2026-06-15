import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { pb } from "../lib/pb";
import { useAuth } from "../lib/auth";
import { useAsync } from "../lib/useAsync";
import type { Assignment, Lesson, LessonProgress, QuizAttempt, Submission } from "../lib/types";
import { Badge, Card, EmptyState, Loader, PageHeader } from "../components/ui";

export default function Dashboard() {
  const { user } = useAuth();
  const q = useAsync(async () => {
    const [lessons, progress, assignments, subs, at] = await Promise.all([
      pb.collection("lessons").getFullList<Lesson>({ sort: "sort,title" }),
      pb.collection("lesson_progress").getFullList<LessonProgress>(),
      pb.collection("assignments").getFullList<Assignment>({ sort: "sort,title" }),
      pb.collection("submissions").getFullList<Submission>(),
      pb.collection("quiz_attempts").getList<QuizAttempt>(1, 3, { sort: "-created", expand: "quiz" }),
    ]);
    return { lessons, progress, assignments, submittedIds: new Set(subs.map((s) => s.assignment)), attempts: at.items };
  });

  if (!q.data) return <Loader loading={q.loading} error={q.error} onRetry={q.reload} />;
  const { lessons, progress, assignments, submittedIds, attempts } = q.data;

  const completed = new Set(progress.filter((p) => p.status === "completed").map((p) => p.lesson));
  const keepGoing = lessons.filter((l) => !completed.has(l.id)).slice(0, 4);
  const upcoming = assignments.filter((a) => !submittedIds.has(a.id));
  const firstName = (user?.name || "").split(" ")[0] || "there";

  return (
    <div>
      <PageHeader title={`Welcome, ${firstName}`} subtitle="An overview of your current coursework." />

      <Section title="Continue your coursework" link={lessons.length ? { to: "/lessons", label: "All lessons" } : undefined}>
        {keepGoing.length === 0 ? (
          <EmptyState>You have completed every lesson in your curriculum.</EmptyState>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {keepGoing.map((l) => (
              <Link key={l.id} to={`/lessons/${l.id}`}>
                <Card className="h-full transition hover:border-ink-300 hover:shadow-md">
                  <div className="font-semibold text-slate-900">{l.title}</div>
                  <div className="mt-2"><Badge>Lesson</Badge></div>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </Section>

      <Section title="Assignments due" link={assignments.length ? { to: "/assignments", label: "All" } : undefined}>
        {assignments.length === 0 ? (
          <EmptyState>No assignments have been posted yet.</EmptyState>
        ) : upcoming.length === 0 ? (
          <EmptyState>You have no outstanding assignments.</EmptyState>
        ) : (
          <div className="space-y-2">
            {upcoming.slice(0, 4).map((a) => (
              <Link key={a.id} to={`/assignments/${a.id}`}>
                <Card className="flex items-center justify-between transition hover:border-ink-300">
                  <span className="font-medium text-slate-800">{a.title}</span>
                  {a.due_date && <span className="text-sm text-slate-500">Due {fmtDate(a.due_date)}</span>}
                </Card>
              </Link>
            ))}
          </div>
        )}
      </Section>

      <Section title="Recent assessments" link={{ to: "/progress", label: "Full record" }}>
        {attempts.length === 0 ? (
          <EmptyState>Complete a quiz from a lesson to see your results here.</EmptyState>
        ) : (
          <div className="space-y-2">
            {attempts.map((a) => (
              <Card key={a.id} className="flex items-center justify-between">
                <span className="font-medium text-slate-800">
                  {(a.expand?.quiz as { title?: string } | undefined)?.title || "Quiz"}
                </span>
                <span className="flex items-center gap-3">
                  <span className="text-sm text-slate-500">{a.score}/{a.max_score}</span>
                  <Badge tone={a.passed ? "green" : "amber"}>{a.passed ? "Passed" : "Not yet passed"}</Badge>
                </span>
              </Card>
            ))}
          </div>
        )}
      </Section>
    </div>
  );
}

function Section({ title, link, children }: { title: string; link?: { to: string; label: string }; children: ReactNode }) {
  return (
    <section className="mb-8">
      <div className="mb-3 flex items-center justify-between border-b border-slate-200/60 pb-2">
        <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">{title}</h2>
        {link && <Link to={link.to} className="text-sm font-medium text-ink-600 hover:text-ink-700">{link.label}</Link>}
      </div>
      {children}
    </section>
  );
}

export function fmtDate(s: string): string {
  if (!s) return "";
  const d = new Date(s);
  if (isNaN(d.getTime())) return s;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}
