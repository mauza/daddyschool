import { Link } from "react-router-dom";
import { pb } from "../lib/pb";
import { useAsync } from "../lib/useAsync";
import type { Lesson, LessonProgress, Subject } from "../lib/types";
import { Badge, Card, EmptyState, Loader, PageHeader } from "../components/ui";

export default function Lessons() {
  const q = useAsync(async () => {
    const [lessons, subjects, pr] = await Promise.all([
      pb.collection("lessons").getFullList<Lesson>({ sort: "sort,title" }),
      pb.collection("subjects").getFullList<Subject>({ sort: "sort,name" }),
      pb.collection("lesson_progress").getFullList<LessonProgress>(),
    ]);
    return { lessons, subjects, completed: new Set(pr.filter((p) => p.status === "completed").map((p) => p.lesson)) };
  });

  if (!q.data) return <Loader loading={q.loading} error={q.error} onRetry={q.reload} />;
  const { lessons, subjects, completed } = q.data;
  if (lessons.length === 0) return (<><PageHeader title="Lessons" /><EmptyState>No lessons yet.</EmptyState></>);

  const bySubject = new Map<string, Lesson[]>();
  for (const l of lessons) {
    const k = l.subject || "";
    if (!bySubject.has(k)) bySubject.set(k, []);
    bySubject.get(k)!.push(l);
  }
  const subjName = (id: string) => subjects.find((s) => s.id === id)?.name || "Other";
  const groups = [...bySubject.entries()].sort((a, b) => subjName(a[0]).localeCompare(subjName(b[0])));

  return (
    <div>
      <PageHeader title="Lessons" subtitle="The full curriculum for your course." />
      <div className="space-y-8">
        {groups.map(([subjectId, items]) => (
          <section key={subjectId || "other"}>
            <h2 className="mb-3 border-b border-slate-200/60 pb-2 text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">{subjName(subjectId)}</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {items.map((l) => (
                <Link key={l.id} to={`/lessons/${l.id}`}>
                  <Card className="flex h-full items-start justify-between transition hover:border-ink-300 hover:shadow-md">
                    <span className="font-semibold text-slate-900">{l.title}</span>
                    {completed.has(l.id) && <Badge tone="green">Completed</Badge>}
                  </Card>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
