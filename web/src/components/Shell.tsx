import type { ReactNode } from "react";
import { NavLink } from "react-router-dom";
import { useAuth } from "../lib/auth";

export interface NavItemDef {
  to: string;
  label: string;
  end?: boolean;
}

export function Shell({ nav, children }: { nav: NavItemDef[]; children: ReactNode }) {
  const { user, logout } = useAuth();
  return (
    <div className="min-h-full">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
          <NavLink to="/" className="mr-1 text-lg font-extrabold tracking-tight text-indigo-600">
            DaddySchool
          </NavLink>
          <div className="ml-auto flex items-center gap-3 order-2 sm:order-none sm:ml-auto">
            <span className="hidden text-sm text-slate-500 sm:inline">
              {user?.name || user?.email}
              {user && user.role !== "student" && (
                <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium uppercase tracking-wide text-slate-500">
                  {user.role}
                </span>
              )}
            </span>
            <button onClick={logout} className="text-sm font-medium text-slate-500 hover:text-slate-800">
              Sign out
            </button>
          </div>
          <nav className="-mx-1 flex w-full items-center gap-1 overflow-x-auto sm:w-auto sm:overflow-visible order-3 sm:order-none">
            {nav.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                className={({ isActive }) =>
                  `whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition ${
                    isActive ? "bg-indigo-50 text-indigo-700" : "text-slate-600 hover:bg-slate-100"
                  }`
                }
              >
                {n.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-4 py-8">{children}</main>
    </div>
  );
}
