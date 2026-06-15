import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { pb } from "../../lib/pb";
import type { Submission, UserRecord } from "../../lib/types";
import { Badge, Card, EmptyState, PageHeader, Spinner } from "../../components/ui";

export default function Roster() {
  const [loading, setLoading] = useState(true);
  const [students, setStudents] = useState<UserRecord[]>([]);
  const [ungraded, setUngraded] = useState<Map<string, number>>(new Map());

  useEffect(() => {
    (async () => {
      try {
        // Access rules already scope to the teacher's school.
        const [kids, subs] = await Promise.all([
          pb.collection("users").getFullList<UserRecord>({ filter: 'role = "student"', sort: "name" }),
          pb.collection("submissions").getFullList<Submission>({ filter: 'status = "submitted"' }),
        ]);
        setStudents(kids);
        const counts = new Map<string, number>();
        for (const s of subs) counts.set(s.student, (counts.get(s.student) || 0) + 1);
        setUngraded(counts);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) return <Spinner />;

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
