import { Link } from "react-router-dom";
import { pb } from "../../lib/pb";
import { useAsync } from "../../lib/useAsync";
import type { Submission, UserRecord } from "../../lib/types";
import { Badge, Card, EmptyState, Loader, PageHeader } from "../../components/ui";

export default function Roster() {
  const q = useAsync(async () => {
    // Access rules already scope to the teacher's school.
    const [students, subs] = await Promise.all([
      pb.collection("users").getFullList<UserRecord>({ filter: 'role = "student"', sort: "name" }),
      pb.collection("submissions").getFullList<Submission>({ filter: 'status = "submitted"' }),
    ]);
    const ungraded = new Map<string, number>();
    for (const s of subs) ungraded.set(s.student, (ungraded.get(s.student) || 0) + 1);
    return { students, ungraded };
  });

  if (!q.data) return <Loader loading={q.loading} error={q.error} onRetry={q.reload} />;
  const { students, ungraded } = q.data;

  return (
    <div>
      <PageHeader title="Students" subtitle="Everyone in your school." />
      {students.length === 0 ? (
        <EmptyState>No students have joined yet. Share your school's join code to enrol them.</EmptyState>
      ) : (
        <div className="space-y-2">
          {students.map((s) => {
            const n = ungraded.get(s.id) || 0;
            return (
              <Link key={s.id} to={`/students/${s.id}`}>
                <Card className="flex items-center justify-between transition hover:border-indigo-300">
                  <span className="font-semibold text-slate-900">{s.name || "(no name)"}</span>
                  {n > 0 && <Badge tone="amber">{n} to grade</Badge>}
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
