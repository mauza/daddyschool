import { Link } from "react-router-dom";
import { pb } from "../lib/pb";
import { useAsync } from "../lib/useAsync";
import type { Assignment, Submission } from "../lib/types";
import { Badge, Card, EmptyState, Loader, PageHeader } from "../components/ui";
import { fmtDate } from "./Dashboard";

type WithLesson = Assignment & { expand?: { lesson?: { id: string; title: string; sort: number } } };

export default function Assignments() {
  const q = useAsync(async () => {
    const [assignments, subs] = await Promise.all([
      pb.collection("assignments").getFullList<WithLesson>({ sort: "sort,title", expand: "lesson" }),
      pb.collection("submissions").getFullList<Submission>(),
    ]);
    return { assignments, byAssignment: new Map(subs.map((s) => [s.assignment, s])) };
  });

  if (!q.data) return <Loader loading={q.loading} error={q.error} onRetry={q.reload} />;
  const { assignments, byAssignment } = q.data;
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
      <PageHeader title="Assignments" subtitle="Your written coursework, organized by week." />
      <div className="space-y-8">
        {groups.map((g) => (
          <section key={g.key}>
            <h2 className="mb-3 border-b border-slate-200/60 pb-2 text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">{g.title}</h2>
            <div className="space-y-2">
              {g.items.map((a) => {
                const sub = byAssignment.get(a.id);
                return (
                  <Link key={a.id} to={`/assignments/${a.id}`}>
                    <Card className="flex items-center justify-between transition hover:border-ink-300">
                      <div>
                        <div className="font-medium text-slate-900">{a.title}</div>
                        {a.due_date && <div className="text-sm text-slate-500">Due {fmtDate(a.due_date)}</div>}
                      </div>
                      {sub ? (
                        <Badge tone={sub.status === "graded" ? "green" : "ink"}>
                          {sub.status === "graded" ? "Graded" : "Submitted"}
                        </Badge>
                      ) : (
                        <Badge tone="amber">Not started</Badge>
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
