import { useEffect, useState } from "react";
import { pb } from "../../lib/pb";
import type { Role, School, UserRecord } from "../../lib/types";
import { useAuth } from "../../lib/auth";
import { Badge, Button, Card, ErrorState, ErrorText, PageHeader, Spinner } from "../../components/ui";

export default function Users() {
  const { user: me } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [nonce, setNonce] = useState(0);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [schools, setSchools] = useState<School[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);

  const load = async () => {
    const [u, s] = await Promise.all([
      pb.collection("users").getFullList<UserRecord>({ sort: "name" }),
      pb.collection("schools").getFullList<School>({ sort: "name" }),
    ]);
    setUsers(u);
    setSchools(s);
  };
  useEffect(() => {
    setLoading(true);
    setError("");
    load()
      .catch((e) => setError((e as { message?: string })?.message || "Couldn't load users."))
      .finally(() => setLoading(false));
  }, [nonce]);

  const schoolName = (id: string) => schools.find((s) => s.id === id)?.name || "—";

  if (loading) return <Spinner />;
  if (error) return <ErrorState message={error} onRetry={() => setNonce((n) => n + 1)} />;

  return (
    <div>
      <PageHeader title="Users" subtitle="Manage roles, schools, and access." />
      <div className="space-y-2">
        {users.map((u) =>
          editingId === u.id ? (
            <UserEditor
              key={u.id}
              user={u}
              schools={schools}
              isSelf={me?.id === u.id}
              onCancel={() => setEditingId(null)}
              onDone={async () => {
                setEditingId(null);
                await load();
              }}
            />
          ) : (
            <Card key={u.id} className="flex items-center justify-between">
              <div>
                <div className="font-semibold text-slate-900">
                  {u.name || "(no name)"} {me?.id === u.id && <span className="text-xs text-slate-400">(you)</span>}
                </div>
                <div className="text-sm text-slate-500">{u.email} · {schoolName(u.school)}</div>
              </div>
              <div className="flex items-center gap-3">
                {!u.active && <Badge tone="slate">Inactive</Badge>}
                <Badge tone={u.role === "admin" ? "indigo" : u.role === "teacher" ? "green" : "slate"}>{u.role}</Badge>
                <button className="text-sm font-medium text-indigo-600 hover:text-indigo-500" onClick={() => setEditingId(u.id)}>
                  Edit
                </button>
              </div>
            </Card>
          ),
        )}
      </div>
    </div>
  );
}

function UserEditor({
  user,
  schools,
  isSelf,
  onCancel,
  onDone,
}: {
  user: UserRecord;
  schools: School[];
  isSelf: boolean;
  onCancel: () => void;
  onDone: () => void;
}) {
  const [role, setRole] = useState<Role>(user.role);
  const [school, setSchool] = useState(user.school);
  const [active, setActive] = useState(user.active);
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setErr("");
    setBusy(true);
    try {
      const body: Record<string, unknown> = { role, school, active };
      if (password) {
        body.password = password;
        body.passwordConfirm = password;
      }
      await pb.collection("users").update(user.id, body);
      onDone();
    } catch (e: unknown) {
      setErr((e as { message?: string })?.message || "Could not update the user.");
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!confirm(`Delete ${user.name || user.email}? This removes their account and work.`)) return;
    setBusy(true);
    try {
      await pb.collection("users").delete(user.id);
      onDone();
    } catch (e: unknown) {
      setErr((e as { message?: string })?.message || "Could not delete the user.");
      setBusy(false);
    }
  };

  return (
    <Card className="border-indigo-200">
      <div className="mb-3 font-semibold text-slate-900">{user.name || user.email}</div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700">Role</span>
          <select value={role} disabled={isSelf} onChange={(e) => setRole(e.target.value as Role)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2.5 outline-none focus:border-indigo-500 disabled:bg-slate-100 disabled:text-slate-400">
            <option value="student">student</option>
            <option value="teacher">teacher</option>
            <option value="admin">admin</option>
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700">School</span>
          <select value={school} onChange={(e) => setSchool(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2.5 outline-none focus:border-indigo-500">
            <option value="">— none —</option>
            {schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label className="block sm:col-span-2">
          <span className="mb-1 block text-sm font-medium text-slate-700">Reset password (optional)</span>
          <input type="text" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="leave blank to keep current"
            className="w-full rounded-xl border border-slate-300 px-3 py-2.5 outline-none focus:border-indigo-500" />
        </label>
      </div>
      <label className="mt-4 flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" checked={active} disabled={isSelf} onChange={(e) => setActive(e.target.checked)} />
        Active (can sign in)
      </label>
      {isSelf && <p className="mt-2 text-xs text-slate-500">You can't change your own role or deactivate yourself.</p>}
      <ErrorText>{err}</ErrorText>
      <div className="mt-4 flex items-center justify-between">
        <div className="flex gap-3">
          <Button onClick={save} disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
          <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        </div>
        {!isSelf && (
          <button onClick={remove} disabled={busy} className="text-sm font-medium text-red-600 hover:text-red-500">Delete user</button>
        )}
      </div>
    </Card>
  );
}
