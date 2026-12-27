import { useState, FormEvent } from "react";
import { useAuth } from "./auth";
import { Logo, FieldError } from "./components";

type Mode = "login" | "signup";

export function AuthScreen() {
  const { login, signup } = useAuth();
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState("");

  function validate() {
    const e: Record<string, string> = {};
    if (mode === "signup" && name.trim().length < 2) e.name = "Enter your display name (at least 2 characters).";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) e.email = "Enter a valid email address (e.g. name@domain.com).";
    if (password.length < 8) e.password = "Password must be at least 8 characters.";
    return e;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setServerError("");
    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSubmitting(true);
    try {
      if (mode === "login") await login(email, password);
      else await signup(email, password, name);
    } catch (err) {
      setServerError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  function switchMode(m: Mode) {
    setMode(m);
    setErrors({});
    setServerError("");
  }

  return (
    <div className="min-h-screen w-full max-w-md mx-auto bg-surface flex flex-col justify-center px-gutter-lg py-gutter-xl border-x border-outline-variant">
      <main className="flex flex-col gap-gutter-xl">
        <header className="flex flex-col gap-gutter-sm">
          <Logo />
          <h1 className="font-headline text-headline-md text-on-surface">
            {mode === "login" ? "Sign in to the match centre" : "Create your account"}
          </h1>
          <p className="font-body text-body-md text-on-surface-variant">
            {mode === "login"
              ? "Track live ball-by-ball scores, make over predictions, and join match chat."
              : "Join live over predictions, climb the leaderboard, and chat during play."}
          </p>
        </header>

        <form onSubmit={handleSubmit} noValidate className="p-gutter-lg rounded-lg bg-surface-container-low border border-outline-variant flex flex-col gap-gutter-lg">
          {mode === "signup" && (
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="auth-name" className="font-label text-label-lg text-on-surface">Name</label>
              <input
                id="auth-name" type="text" autoComplete="name" value={name}
                onChange={e => setName(e.target.value)}
                aria-invalid={!!errors.name} aria-describedby={errors.name ? "err-name" : undefined}
                className={`w-full min-h-touch-min px-gutter-md rounded bg-surface-container border text-on-surface placeholder-on-surface-variant font-body text-body-md focus:outline-none focus:border-accent ${errors.name ? "border-error" : "border-outline-variant"}`}
              />
              {errors.name && <FieldError id="err-name" message={errors.name} />}
            </div>
          )}

          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="auth-email" className="font-label text-label-lg text-on-surface">Email</label>
            <input
              id="auth-email" type="email" autoComplete="email" value={email}
              onChange={e => setEmail(e.target.value)}
              aria-invalid={!!errors.email} aria-describedby={errors.email ? "err-email" : undefined}
              placeholder="you@example.com"
              className={`w-full min-h-touch-min px-gutter-md rounded bg-surface-container border text-on-surface placeholder-on-surface-variant font-body text-body-md focus:outline-none focus:border-accent ${errors.email ? "border-error" : "border-outline-variant"}`}
            />
            {errors.email && <FieldError id="err-email" message={errors.email} />}
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <div className="flex items-center justify-between">
              <label htmlFor="auth-password" className="font-label text-label-lg text-on-surface">Password</label>
            </div>
            <div className="relative flex items-center">
              <input
                id="auth-password" type={showPw ? "text" : "password"}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                value={password} onChange={e => setPassword(e.target.value)}
                aria-invalid={!!errors.password} aria-describedby={errors.password ? "err-password" : undefined}
                placeholder="Enter your password"
                className={`w-full min-h-touch-min pl-gutter-md pr-12 rounded bg-surface-container border text-on-surface placeholder-on-surface-variant font-body text-body-md focus:outline-none focus:border-accent ${errors.password ? "border-error" : "border-outline-variant"}`}
              />
              <button type="button" aria-label={showPw ? "Hide password" : "Show password"}
                onClick={() => setShowPw(v => !v)}
                className="absolute right-0 min-h-touch-min min-w-touch-min flex items-center justify-center text-on-surface-variant hover:text-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  {showPw ? "visibility_off" : "visibility"}
                </span>
              </button>
            </div>
            {errors.password && <FieldError id="err-password" message={errors.password} />}
          </div>

          {serverError && (
            <p role="alert" className="font-body text-body-sm text-error">{serverError}</p>
          )}

          <button type="submit" disabled={submitting}
            className="w-full min-h-touch-min px-gutter-lg rounded bg-primary-container text-on-primary-container font-label text-label-lg disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
            {submitting ? "Please wait…" : mode === "login" ? "Log In" : "Create Account"}
          </button>
        </form>

        <div className="flex items-center justify-center gap-gutter-xs">
          <span className="font-body text-body-md text-on-surface-variant">
            {mode === "login" ? "New to Krikbuzz Live?" : "Already have an account?"}
          </span>
          <button onClick={() => switchMode(mode === "login" ? "signup" : "login")}
            className="font-label text-label-lg text-primary min-h-touch-min inline-flex items-center px-gutter-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded">
            {mode === "login" ? "Create account" : "Log in"}
          </button>
        </div>
      </main>
    </div>
  );
}
