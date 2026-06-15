import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { pb } from "../lib/pb";
import type { Assignment, Submission } from "../lib/types";
import { Badge, Card, EmptyState, PageHeader, Spinner } from "../components/ui";
import { fmtDate } from "./Dashboard";

type WithLesson = Assignment & { expand?: { lesson?: { id: string; title: string; sort: number } } };

export default function Assignments() {
  const [loading, setLoading] = useState(true);
  const [assignments, setAssignments] = useState<WithLesson[]>([]);
  const [byAssignment, setByAssignment] = useState<Map<string, Submission>>(new Map());

  useEffect(() => {
    (async () => {
      try {
        const [asg, subs] = await Promise.all([
          pb.collection("assignments").getFullList<WithLesson>({ sort: "sort,title", expand: "lesson" }),
          pb.collection("submissions").getFullList<Submission>(),
        ]);
        setAssignments(asg);
        setByAssignment(new Map(subs.map((s) => [s.assignment, s])));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) return <Spinner />;
  if (assignments.length === 0) return (<><PageHeader title="Assignments" /><EmptyState>No assignments yet.</EmptyState></>);

  // Group by week (the linked lesson), preserving sort order.
  const groups: { key: string; title: string; sort: number; items: WithLesson[] }[] = [];
  const index = new Map<string, number>();
  for (const a of assignments) {
    const lesson = a.expand?.lesson;
    const gkey = lesson?.id || "other";
    if (!index.has(gkey)) {
      index.set(gkey, groups.length);
      groups.push({ key: gkey, title: lesson?.title || "Other", sort: lesson?.sort ?? 999, items: [] });
    }
    groups[index.get(gkey)!].items.push(a);
  }
  groups.sort((x, y) => x.sort - y.sort);

  return (
    <div>
      <PageHeader title="Assignments" subtitle="Your daily writing tasks, by week." />
      <div className="space-y-8">
        {groups.map((g) => (
          <section key={g.key}>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">{g.title}</h2>
            <div className="space-y-2">
              {g.items.map((a) => {
                const sub = byAssignment.get(a.id);
                return (
                  <Link key={a.id} to={`/assignments/${a.id}`}>
                    <Card className="flex items-center justify-between transition hover:border-indigo-300">
                      <div>
                        <div className="font-medium text-slate-900">{a.title}</div>
                        {a.due_date && <div className="text-sm text-slate-500">Due {fmtDate(a.due_date)}</div>}
                      </div>
                      {sub ? (
                        <Badge tone={sub.status === "graded" ? "green" : "indigo"}>
                          {sub.status === "graded" ? "Graded" : "Submitted"}
                        </Badge>
                      ) : (
                        <Badge tone="amber">To do</Badge>
                      )}
                    </Card>
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
