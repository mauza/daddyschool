import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { pb } from "./pb";
import type { UserRecord } from "./types";

interface AuthState {
  user: UserRecord | null;
  login: (email: string, password: string) => Promise<void>;
  signup: (input: SignupInput) => Promise<void>;
  logout: () => void;
}

export interface SignupInput {
  name: string;
  email: string;
  password: string;
  joinCode: string;
}

const AuthContext = createContext<AuthState | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserRecord | null>(
    (pb.authStore.record as UserRecord) ?? null,
  );

  useEffect(() => {
    return pb.authStore.onChange(() => {
      setUser((pb.authStore.record as UserRecord) ?? null);
    });
  }, []);

  const login = async (email: string, password: string) => {
    await pb.collection("users").authWithPassword(email, password);
  };

  const signup = async ({ name, email, password, joinCode }: SignupInput) => {
    // join_code is read by the signup hook to enrol the student; role/school are
    // forced server-side.
    await pb.collection("users").create({
      name,
      email,
      password,
      passwordConfirm: password,
      join_code: joinCode,
    });
    // Best-effort: send a verification email if SMTP is configured (no-op otherwise).
    try {
      await pb.collection("users").requestVerification(email);
    } catch {
      /* email not configured yet — the join code already gated signup */
    }
    await pb.collection("users").authWithPassword(email, password);
  };

  const logout = () => pb.authStore.clear();

  return (
    <AuthContext.Provider value={{ user, login, signup, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
