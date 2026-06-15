import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { pb } from "../lib/pb";
import { useAuth } from "../lib/auth";
import type { Assignment, Lesson, LessonProgress, QuizAttempt, Submission } from "../lib/types";
import { Badge, Card, EmptyState, PageHeader, Spinner } from "../components/ui";

export default function Dashboard() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [progress, setProgress] = useState<LessonProgress[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [submittedIds, setSubmittedIds] = useState<Set<string>>(new Set());
  const [attempts, setAttempts] = useState<QuizAttempt[]>([]);

  useEffect(() => {
    (async () => {
      try {
        const [ls, pr, asg, subs, at] = await Promise.all([
          pb.collection("lessons").getFullList<Lesson>({ sort: "sort,title" }),
          pb.collection("lesson_progress").getFullList<LessonProgress>(),
          pb.collection("assignments").getFullList<Assignment>({ sort: "sort,title" }),
          pb.collection("submissions").getFullList<Submission>(),
          pb.collection("quiz_attempts").getList<QuizAttempt>(1, 3, { sort: "-created", expand: "quiz" }),
        ]);
        setLessons(ls);
        setProgress(pr);
        setAssignments(asg);
        setSubmittedIds(new Set(subs.map((s) => s.assignment)));
        setAttempts(at.items);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) return <Spinner />;

  const completed = new Set(progress.filter((p) => p.status === "completed").map((p) => p.lesson));
  const keepGoing = lessons.filter((l) => !completed.has(l.id)).slice(0, 4);
  const upcoming = assignments.filter((a) => !submittedIds.has(a.id));
  const firstName = (user?.name || "").split(" ")[0] || "there";

  return (
    <div>
      <PageHeader title={`Hi, ${firstName}`} subtitle="Here's what's next for you." />

      <Section title="Keep going" link={lessons.length ? { to: "/lessons", label: "All lessons" } : undefined}>
        {keepGoing.length === 0 ? (
          <EmptyState>You've completed every lesson. Nice work! 🎉</EmptyState>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {keepGoing.map((l) => (
              <Link key={l.id} to={`/lessons/${l.id}`}>
                <Card className="h-full transition hover:border-indigo-300 hover:shadow-md">
                  <div className="font-semibold text-slate-900">{l.title}</div>
                  <div className="mt-2"><Badge>Lesson</Badge></div>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </Section>

      <Section title="To do" link={assignments.length ? { to: "/assignments", label: "All" } : undefined}>
        {assignments.length === 0 ? (
          <EmptyState>No assignments yet.</EmptyState>
        ) : upcoming.length === 0 ? (
          <EmptyState>You're all caught up on assignments. 🎉</EmptyState>
        ) : (
          <div className="space-y-2">
            {upcoming.slice(0, 4).map((a) => (
              <Link key={a.id} to={`/assignments/${a.id}`}>
                <Card className="flex items-center justify-between transition hover:border-indigo-300">
                  <span className="font-medium text-slate-800">{a.title}</span>
                  {a.due_date && <span className="text-sm text-slate-500">Due {fmtDate(a.due_date)}</span>}
                </Card>
              </Link>
            ))}
          </div>
        )}
      </Section>

      <Section title="Recent quizzes" link={{ to: "/progress", label: "History" }}>
        {attempts.length === 0 ? (
          <EmptyState>Take a quiz from a lesson to see results here.</EmptyState>
        ) : (
          <div className="space-y-2">
            {attempts.map((a) => (
              <Card key={a.id} className="flex items-center justify-between">
                <span className="font-medium text-slate-800">
                  {(a.expand?.quiz as { title?: string } | undefined)?.title || "Quiz"}
                </span>
                <span className="flex items-center gap-3">
                  <span className="text-sm text-slate-500">{a.score}/{a.max_score}</span>
                  <Badge tone={a.passed ? "green" : "amber"}>{a.passed ? "Passed" : "Keep trying"}</Badge>
                </span>
              </Card>
            ))}
          </div>
        )}
      </Section>
    </div>
  );
}

function Section({ title, link, children }: { title: string; link?: { to: string; label: string }; children: React.ReactNode }) {
  return (
    <section className="mb-8">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
        {link && <Link to={link.to} className="text-sm font-medium text-indigo-600 hover:text-indigo-500">{link.label}</Link>}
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
