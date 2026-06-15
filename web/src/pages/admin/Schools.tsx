import { useEffect, useState } from "react";
import { pb } from "../../lib/pb";
import type { Curriculum, School, SchoolCodes } from "../../lib/types";
import { Badge, Button, Card, ErrorState, ErrorText, PageHeader, Spinner } from "../../components/ui";

type Draft = {
  id?: string;
  name: string;
  description: string;
  curriculum: string;
  active: boolean;
};

const empty = (curriculum = ""): Draft => ({
  name: "",
  description: "",
  curriculum,
  active: true,
});

export default function Schools() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [nonce, setNonce] = useState(0);
  const [schools, setSchools] = useState<School[]>([]);
  const [curricula, setCurricula] = useState<Curriculum[]>([]);
  // Codes are private (hidden fields); the admin-only /api/school-codes route is
  // the only way the web app can read them. Keyed by school id.
  const [codes, setCodes] = useState<Record<string, SchoolCodes>>({});
  const [editing, setEditing] = useState<Draft | null>(null);

  const load = async () => {
    const [s, c, codeList] = await Promise.all([
      pb.collection("schools").getFullList<School>({ sort: "name" }),
      pb.collection("curricula").getFullList<Curriculum>({ sort: "name" }),
      pb.send<SchoolCodes[]>("/api/school-codes", { method: "GET" }),
    ]);
    setSchools(s);
    setCurricula(c);
    setCodes(Object.fromEntries(codeList.map((x) => [x.id, x])));
  };

  useEffect(() => {
    setLoading(true);
    setError("");
    load()
      .catch((e) => setError((e as { message?: string })?.message || "Couldn't load schools."))
      .finally(() => setLoading(false));
  }, [nonce]);

  const currName = (id: string) => curricula.find((c) => c.id === id)?.name || "—";

  if (loading) return <Spinner />;
  if (error) return <ErrorState message={error} onRetry={() => setNonce((n) => n + 1)} />;

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <PageHeader title="Schools" subtitle="Create schools and manage their access codes." />
        {!editing && <Button onClick={() => setEditing(empty(curricula[0]?.id || ""))}>New school</Button>}
      </div>

      {editing && (
        <SchoolForm
          draft={editing}
          curricula={curricula}
          onCancel={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await load();
          }}
        />
      )}

      <div className="mt-4 space-y-3">
        {schools.map((s) => {
          const code = codes[s.id];
          return (
            <Card key={s.id}>
              <div className="flex items-center justify-between">
                <div className="font-semibold text-slate-900">{s.name}</div>
                <div className="flex items-center gap-3">
                  <Badge tone={s.active ? "green" : "slate"}>{s.active ? "Active" : "Inactive"}</Badge>
                  <button
                    className="text-sm font-medium text-ink-600 hover:text-ink-700"
                    onClick={() =>
                      setEditing({
                        id: s.id,
                        name: s.name,
                        description: s.description,
                        curriculum: s.curriculum,
                        active: s.active,
                      })
                    }
                  >
                    Edit
                  </button>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm text-slate-500">
                <span>Curriculum: {currName(s.curriculum)}</span>
                <span>Student code: <code className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-700">{code?.join_code || "—"}</code></span>
                <span>Teacher code: <code className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-700">{code?.teacher_code || "—"}</code></span>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

function SchoolForm({
  draft,
  curricula,
  onCancel,
  onSaved,
}: {
  draft: Draft;
  curricula: Curriculum[];
  onCancel: () => void;
  onSaved: () => void;
}) {
  const [d, setD] = useState<Draft>(draft);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof Draft, v: string | boolean) => setD((x) => ({ ...x, [k]: v }));

  const save = async () => {
    setErr("");
    setBusy(true);
    try {
      const body = {
        name: d.name,
        description: d.description,
        curriculum: d.curriculum,
        active: d.active,
      };
      // Enrollment codes are generated server-side on creation; we never send them.
      if (d.id) await pb.collection("schools").update(d.id, body);
      else await pb.collection("schools").create({ key: slug(d.name), ...body });
      onSaved();
    } catch (e: unknown) {
      setErr((e as { message?: string })?.message || "Could not save the school.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="border-ink-200">
      <h3 className="mb-4 font-serif text-lg font-semibold text-ink-900">{d.id ? "Edit school" : "New school"}</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <Text label="Name" value={d.name} onChange={(v) => set("name", v)} />
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700">Curriculum</span>
          <select value={d.curriculum} onChange={(e) => set("curriculum", e.target.value)}
            className="w-full rounded-md border border-slate-300 px-3 py-2.5 outline-none focus:border-ink-500">
            <option value="" disabled>Choose…</option>
            {curricula.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <Text label="Description" value={d.description} onChange={(v) => set("description", v)} className="sm:col-span-2" />
      </div>
      <label className="mt-4 flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" checked={d.active} onChange={(e) => set("active", e.target.checked)} />
        Active (accepting sign-ups)
      </label>
      <p className="mt-3 text-sm text-slate-500">
        Student and teacher enrollment codes are generated automatically when the school is created, and are
        shown in the list above.
      </p>
      <ErrorText>{err}</ErrorText>
      <div className="mt-4 flex gap-3">
        <Button onClick={save} disabled={busy || !d.name || !d.curriculum}>
          {busy ? "Saving…" : "Save school"}
        </Button>
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </Card>
  );
}

function Text({ label, value, onChange, className = "" }: { label: string; value: string; onChange: (v: string) => void; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>
      <input value={value} onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-md border border-slate-300 px-3 py-2.5 outline-none focus:border-ink-500" />
    </label>
  );
}

function slug(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || `school-${Date.now()}`;
}
