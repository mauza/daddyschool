import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { pb, fileURL, getFileToken } from "../lib/pb";
import { useAuth } from "../lib/auth";
import type { Assignment, Submission } from "../lib/types";
import { Badge, Button, Card, ErrorState, ErrorText, Spinner } from "../components/ui";
import { fmtDate } from "./Dashboard";

export default function AssignmentView() {
  const { id = "" } = useParams();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [nonce, setNonce] = useState(0);
  const [assignment, setAssignment] = useState<Assignment | null>(null);
  const [submission, setSubmission] = useState<Submission | null>(null);
  const [fileToken, setFileToken] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const a = await pb.collection("assignments").getOne<Assignment>(id);
        const sub = await pb.collection("submissions").getFirstListItem<Submission>(`assignment="${id}"`).catch(() => null);
        const token = await getFileToken().catch(() => "");
        if (!alive) return;
        setAssignment(a);
        setSubmission(sub);
        setFileToken(token);
        if (sub) setText(sub.content || "");
      } catch (e) {
        if (alive) setError((e as { message?: string })?.message || "Couldn't load this assignment.");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [id, nonce]);

  const submit = async () => {
    if (!user) return;
    setErr("");
    setBusy(true);
    try {
      const form = new FormData();
      form.set("assignment", id);
      form.set("student", user.id);
      form.set("content", text);
      form.set("status", "submitted");
      form.set("submitted_at", new Date().toISOString());
      const files = fileRef.current?.files;
      if (files) for (const f of Array.from(files)) form.append("attachments", f);
      const saved = submission
        ? await pb.collection("submissions").update<Submission>(submission.id, form)
        : await pb.collection("submissions").create<Submission>(form);
      setSubmission(saved);
      if (fileRef.current) fileRef.current.value = "";
    } catch {
      setErr("Couldn't submit. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Spinner />;
  if (error) return <ErrorState message={error} onRetry={() => setNonce((n) => n + 1)} />;
  if (!assignment) return <Card>Assignment not found.</Card>;

  const graded = submission?.status === "graded";

  return (
    <article>
      <Link to="/assignments" className="text-sm font-medium text-ink-600 hover:text-ink-700">← Assignments</Link>
      <div className="mt-3 flex items-start justify-between gap-4">
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink-900">{assignment.title}</h1>
        {assignment.due_date && <span className="shrink-0 text-sm text-slate-500">Due {fmtDate(assignment.due_date)}</span>}
      </div>

      <Card className="mt-5">
        <div className="md">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{assignment.instructions || "_No instructions._"}</ReactMarkdown>
        </div>
      </Card>

      {graded && (
        <Card className="mt-5 border-emerald-200 bg-emerald-50/60">
          <div className="flex items-center gap-2"><Badge tone="green">Graded</Badge>{submission?.grade && <span className="font-semibold">{submission.grade}</span>}</div>
          {submission?.feedback && <p className="mt-2 whitespace-pre-wrap text-slate-700">{submission.feedback}</p>}
        </Card>
      )}

      <Card className="mt-5">
        <h2 className="mb-3 font-serif text-xl font-semibold text-ink-900">
          {graded ? "Your submission" : submission ? "Edit your submission" : "Submit your work"}
        </h2>

        {graded ? (
          <>
            {submission?.content && <p className="whitespace-pre-wrap text-slate-700">{submission.content}</p>}
            <SubmissionFiles submission={submission!} token={fileToken} />
            <p className="mt-3 text-sm text-slate-500">This assignment has been graded and can no longer be edited.</p>
          </>
        ) : (
          <>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={6}
              placeholder="Compose your response, or describe the file you are uploading…"
              className="w-full rounded-md border border-slate-300 p-3 leading-relaxed outline-none transition focus:border-ink-500 focus:ring-2 focus:ring-ink-200"
            />
            {submission && <SubmissionFiles submission={submission} token={fileToken} />}
            <input ref={fileRef} type="file" multiple className="mt-3 block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:font-medium hover:file:bg-slate-200" />
            <div className="mt-4 flex items-center gap-3">
              <Button onClick={submit} disabled={busy}>{busy ? "Submitting…" : submission ? "Update submission" : "Submit"}</Button>
              <ErrorText>{err}</ErrorText>
            </div>
          </>
        )}
      </Card>
    </article>
  );
}

function SubmissionFiles({ submission, token }: { submission: Submission; token: string }) {
  if (!submission.attachments?.length) return null;
  return (
    <ul className="mt-2 space-y-1 text-sm">
      {submission.attachments.map((f) => (
        <li key={f}><a className="text-ink-600 underline" href={fileURL(submission, f, token)} target="_blank" rel="noreferrer">{f}</a></li>
      ))}
    </ul>
  );
}
