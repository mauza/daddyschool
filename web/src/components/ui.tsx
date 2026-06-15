import type { ButtonHTMLAttributes, ReactNode } from "react";

export function Spinner() {
  return (
    <div className="flex justify-center py-12">
      <div className="h-8 w-8 animate-spin rounded-full border-3 border-slate-300 border-t-ink-600" />
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-lg border border-slate-200/80 bg-white p-5 shadow-sm ${className}`}>
      {children}
    </div>
  );
}

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "subtle" }) {
  const base =
    "inline-flex items-center justify-center gap-2 rounded-md px-4 py-2.5 text-sm font-semibold tracking-tight transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-300 disabled:cursor-not-allowed disabled:opacity-50";
  const styles = {
    primary: "bg-ink-700 text-white shadow-sm hover:bg-ink-600",
    ghost: "border border-slate-300 bg-white text-ink-700 hover:border-ink-300 hover:bg-ink-50",
    subtle: "bg-slate-100 text-slate-700 hover:bg-slate-200",
  }[variant];
  return <button className={`${base} ${styles} ${className}`} {...props} />;
}

export function Badge({ children, tone = "slate" }: { children: ReactNode; tone?: "slate" | "green" | "amber" | "ink" }) {
  const styles = {
    slate: "bg-slate-50 text-slate-600 ring-slate-500/20",
    green: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
    amber: "bg-amber-50 text-amber-700 ring-amber-600/20",
    ink: "bg-ink-50 text-ink-700 ring-ink-600/20",
  }[tone];
  return (
    <span className={`inline-flex items-center rounded px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${styles}`}>
      {children}
    </span>
  );
}

export function PageHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="mb-7 border-b border-slate-200/70 pb-5">
      <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink-900">{title}</h1>
      {subtitle && <p className="mt-1.5 text-[15px] text-slate-500">{subtitle}</p>}
    </div>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null;
  return <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{children}</p>;
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <Card className="text-center text-slate-500">{children}</Card>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Card className="text-center">
      <p className="text-slate-700">{message}</p>
      {onRetry && (
        <div className="mt-4">
          <Button variant="ghost" onClick={onRetry}>Try again</Button>
        </div>
      )}
    </Card>
  );
}

// Renders spinner while loading, an error card on failure, otherwise the children.
export function Loader({
  loading,
  error,
  onRetry,
  children,
}: {
  loading: boolean;
  error?: string;
  onRetry?: () => void;
  children?: ReactNode;
}) {
  if (loading) return <Spinner />;
  if (error) return <ErrorState message={error} onRetry={onRetry} />;
  return <>{children}</>;
}
