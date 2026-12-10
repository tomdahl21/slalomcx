import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { authMode, isSignedIn, useViewer, type ViewerContext } from "@/lib/auth";
import { MIN_PASSWORD } from "@/lib/auth/account";
import { getRepository } from "@/lib/repo";
import { SlalomLogo } from "@/components/frame/SlalomLogo";

/** Your own panel's address, or the start of the Floor if you don't have one. */
async function homeFor(viewer: ViewerContext): Promise<string> {
  if (!isSignedIn(viewer)) return "/";
  const me = (await getRepository().listPeople({ asViewer: viewer })).find((p) => p.id === viewer.personId);
  return me ? `/people/${me.slug}` : "/";
}

export function Shell({ title, children, wide }: { title: string; children: ReactNode; wide?: boolean }) {
  const h = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    document.title = `${title} · Open Studio`;
    h.current?.focus();
  }, [title]);
  return (
    <main className="auth-page">
      <div className={wide ? "auth-card is-wide" : "auth-card"}>
        <Link to="/" className="auth-logo" aria-label="Open Studio, back to everyone">
          <SlalomLogo height={16} title="Slalom" />
        </Link>
        <h1 className="auth-h" tabIndex={-1} ref={h}>
          {title}
        </h1>
        {children}
      </div>
    </main>
  );
}

export function Field(props: {
  label: string;
  type: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
  hint?: string;
  list?: string;
  inputMode?: "numeric";
}) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const isPassword = props.type === "password";
  return (
    <div className="ed-field">
      <label htmlFor={id}>{props.label}</label>
      <div className="auth-input">
        <input
          id={id}
          type={isPassword && shown ? "text" : props.type}
          value={props.value}
          onChange={(e) => props.onChange(e.target.value)}
          autoComplete={props.autoComplete}
          list={props.list}
          inputMode={props.inputMode}
          required
          aria-describedby={props.hint ? `${id}-hint` : undefined}
        />
        {isPassword && (
          <button type="button" className="auth-show" aria-pressed={shown} onClick={() => setShown(!shown)}>
            {shown ? "Hide" : "Show"}
          </button>
        )}
      </div>
      {props.hint && (
        <p id={`${id}-hint`} className="drawer-hint mt-1">
          {props.hint}
        </p>
      )}
    </div>
  );
}

export function Problem({ text }: { text: string | null }) {
  return text ? (
    <p className="drawer-error" role="alert">
      {text}
    </p>
  ) : null;
}

export function SignInPage() {
  const { auth, account, viewer } = useViewer();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [sent, setSent] = useState(false);

  if (authMode !== "cloud" || !account || !auth) {
    return (
      <Shell title="Sign in">
        <p className="auth-text">
          {authMode === "personas"
            ? "This is the development build. Choose who to view as with the switcher at the bottom of the Floor."
            : "Sign-in isn't switched on for this site yet."}
        </p>
        <Link to="/" className="ed-link">
          Back to everyone
        </Link>
      </Shell>
    );
  }

  if (auth.status === "loading") {
    return (
      <Shell title="Sign in">
        <p className="auth-text" role="status">
          Checking whether you're signed in.
        </p>
      </Shell>
    );
  }

  if (auth.status === "signed-in") {
    return (
      <Shell title="You're signed in">
        <p className="auth-text">Signed in as {auth.email}.</p>
        <Problem text={auth.problem ?? null} />
        <div className="flex flex-wrap gap-2">
          {isSignedIn(viewer) && (
            <button type="button" className="ed-btn is-primary" onClick={async () => navigate(await homeFor(viewer))}>
              Go to my panel
            </button>
          )}
          <button type="button" className="ed-btn" onClick={() => account.signOut()}>
            Sign out
          </button>
        </div>
      </Shell>
    );
  }

  if (resetting) {
    const submit = async (e: FormEvent) => {
      e.preventDefault();
      setBusy(true);
      const err = await account.requestReset(email, `${window.location.origin}/welcome`);
      setBusy(false);
      setError(err);
      setSent(!err);
    };
    return (
      <Shell title="Reset your password">
        {sent ? (
          <p className="auth-text" role="status">
            If there's an account for {email.trim()}, a reset link is on its way. It works once, for an hour.
          </p>
        ) : (
          <form className="auth-form" onSubmit={submit}>
            <Problem text={error} />
            <Field label="Email" type="email" value={email} onChange={setEmail} autoComplete="email" />
            <button type="submit" className="ed-btn is-primary" disabled={busy}>
              {busy ? "Sending" : "Send a reset link"}
            </button>
          </form>
        )}
        <button
          type="button"
          className="ed-link self-start"
          onClick={() => {
            setResetting(false);
            setSent(false);
            setError(null);
          }}
        >
          Back to sign in
        </button>
      </Shell>
    );
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const err = await account.signIn(email, password);
    setBusy(false);
    setError(err);
    if (err) return;
    setPassword("");
    // Straight to your panel. Someone with no invite stays here and reads why.
    const now = account.get();
    if (now.status === "signed-in" && !now.problem) navigate(await homeFor(now.viewer));
  };
  return (
    <Shell title="Sign in">
      <p className="auth-text">For people in Slalom's customer experience practice. You need an invite.</p>
      <form className="auth-form" onSubmit={submit}>
        <Problem text={error} />
        <Field label="Email" type="email" value={email} onChange={setEmail} autoComplete="email" />
        <Field
          label="Password"
          type="password"
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
        />
        <button type="submit" className="ed-btn is-primary" disabled={busy}>
          {busy ? "Signing in" : "Sign in"}
        </button>
      </form>
      <button
        type="button"
        className="ed-link self-start"
        onClick={() => {
          setResetting(true);
          setError(null);
        }}
      >
        Forgot your password?
      </button>
    </Shell>
  );
}

/** Where invite and reset links land: choose a password, then go to your panel. */
export function WelcomePage() {
  const { auth, account, viewer } = useViewer();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const signedIn = auth?.status === "signed-in";
  const needs = account?.needsPassword() ?? false;
  useEffect(() => {
    if (signedIn && !needs) void homeFor(viewer).then((to) => navigate(to, { replace: true }));
  }, [signedIn, needs, viewer, navigate]);

  if (!account || !auth || auth.status === "loading") {
    return (
      <Shell title="Welcome">
        <p className="auth-text" role="status">
          {account ? "Checking your link." : "Sign-in isn't switched on for this site yet."}
        </p>
      </Shell>
    );
  }
  if (auth.status === "signed-out") {
    return (
      <Shell title="That link didn't work">
        <p className="auth-text">It may have expired or been used already. Links work once, for an hour.</p>
        <Link to="/sign-in" className="ed-link">
          Sign in, or ask for a new reset link
        </Link>
      </Shell>
    );
  }
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const err = await account.setPassword(password);
    setBusy(false);
    setError(err);
  };
  return (
    <Shell title="Choose a password">
      <p className="auth-text">You're signed in as {auth.email}. Choose a password for next time.</p>
      <Problem text={auth.problem ?? null} />
      <form className="auth-form" onSubmit={submit}>
        <Problem text={error} />
        <Field
          label="New password"
          type="password"
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          hint={`At least ${MIN_PASSWORD} characters. A short sentence works well.`}
        />
        <button type="submit" className="ed-btn is-primary" disabled={busy}>
          {busy ? "Saving" : "Save password"}
        </button>
      </form>
    </Shell>
  );
}

/** Sends someone who arrived from an invite or reset link to choose a password, wherever they landed. */
export function PasswordGate() {
  const { auth, account } = useViewer();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const go = auth?.status === "signed-in" && !!account?.needsPassword() && pathname !== "/welcome";
  useEffect(() => {
    if (go) navigate("/welcome", { replace: true });
  }, [go, navigate]);
  return null;
}
