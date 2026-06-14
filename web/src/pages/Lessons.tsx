import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { pb } from "../lib/pb";
import type { Lesson, LessonProgress, Subject } from "../lib/types";
import { Badge, Card, EmptyState, PageHeader, Spinner } from "../components/ui";

export default function Lessons() {
  const [loading, setLoading] = useState(true);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [completed, setCompleted] = useState<Set<string>>(new Set());

  useEffect(() => {
    (async () => {
      try {
        const [ls, subs, pr] = await Promise.all([
          pb.collection("lessons").getFullList<Lesson>({ sort: "sort,title" }),
          pb.collection("subjects").getFullList<Subject>({ sort: "sort,name" }),
          pb.collection("lesson_progress").getFullList<LessonProgress>(),
        ]);
        setLessons(ls);
        setSubjects(subs);
        setCompleted(new Set(pr.filter((p) => p.status === "completed").map((p) => p.lesson)));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) return <Spinner />;
  if (lessons.length === 0) return (<><PageHeader title="Lessons" /><EmptyState>No lessons yet.</EmptyState></>);

  // Group lessons by subject; ungrouped lessons go under "Other".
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
      <PageHeader title="Lessons" subtitle="Everything in your curriculum." />
      <div className="space-y-8">
        {groups.map(([subjectId, items]) => (
          <section key={subjectId || "other"}>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">{subjName(subjectId)}</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {items.map((l) => (
                <Link key={l.id} to={`/lessons/${l.id}`}>
                  <Card className="flex h-full items-start justify-between transition hover:border-indigo-300 hover:shadow-md">
                    <span className="font-semibold text-slate-900">{l.title}</span>
                    {completed.has(l.id) && <Badge tone="green">Done</Badge>}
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
