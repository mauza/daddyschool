import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { Button, ErrorText } from "../components/ui";
import { AuthShell, Field } from "./Login";

export default function Signup() {
  const { signup, user } = useAuth();
  const nav = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      await signup({ name, email, password, joinCode: joinCode.trim() });
      nav("/", { replace: true });
    } catch (e: unknown) {
      setErr(messageFor(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="Join your school"
      footer={<>Already have an account? <Link className="font-semibold text-indigo-600" to="/login">Sign in</Link></>}
    >
      <form onSubmit={submit} className="space-y-4">
        <Field label="Your name" value={name} onChange={setName} autoComplete="name" />
        <Field label="Email" type="email" value={email} onChange={setEmail} autoComplete="email" />
        <Field label="Password" type="password" value={password} onChange={setPassword} autoComplete="new-password" />
        <Field label="School join code" value={joinCode} onChange={setJoinCode} placeholder="e.g. SCI-9-2026" />
        <ErrorText>{err}</ErrorText>
        <Button type="submit" disabled={busy} className="w-full">{busy ? "Creating…" : "Create account"}</Button>
      </form>
    </AuthShell>
  );
}

function messageFor(e: unknown): string {
  // The signup hook returns 400 with a helpful message for bad/missing codes.
  const anyErr = e as { response?: { message?: string }; message?: string };
  const msg = anyErr?.response?.message || anyErr?.message;
  if (msg && /join code/i.test(msg)) return msg;
  if (msg && /validation|already exists|email/i.test(msg)) return "That email is already in use, or the details are invalid.";
  return "Couldn't create your account. Check your join code and try again.";
}
