import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { pb } from "../lib/pb";
import type { Assignment, Submission } from "../lib/types";
import { Badge, Card, EmptyState, PageHeader, Spinner } from "../components/ui";
import { fmtDate } from "./Dashboard";

export default function Assignments() {
  const [loading, setLoading] = useState(true);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [byAssignment, setByAssignment] = useState<Map<string, Submission>>(new Map());

  useEffect(() => {
    (async () => {
      try {
        const [asg, subs] = await Promise.all([
          pb.collection("assignments").getFullList<Assignment>({ sort: "due_date,title" }),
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

  return (
    <div>
      <PageHeader title="Assignments" subtitle="Work to turn in." />
      <div className="space-y-2">
        {assignments.map((a) => {
          const sub = byAssignment.get(a.id);
          return (
            <Link key={a.id} to={`/assignments/${a.id}`}>
              <Card className="flex items-center justify-between transition hover:border-indigo-300">
                <div>
                  <div className="font-semibold text-slate-900">{a.title}</div>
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
    </div>
  );
}
