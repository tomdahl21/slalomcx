import { useCallback, useEffect, useId, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { authMode, useViewer, type Actor } from "@/lib/auth";
import { canInvite } from "@/lib/permissions";
import { getRepository } from "@/lib/repo";
import { InviteInput, type Invite } from "@/lib/invites";
import { CAPABILITIES, OFFICES, type CapabilityId } from "@/content/capabilities";
import { Field, Problem, Shell } from "./Account";

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });

/** Where invite links land: they sign in from the email, then choose a password. */
const welcomeUrl = () => `${window.location.origin}/welcome`;

/**
 * Staff invite people here. The repository creates the person and the invite, then sign-in emails them a
 * one-time link. Their panel stays hidden from visitors until a curator publishes it.
 */
export default function InvitePage() {
  const { viewer, auth, account } = useViewer();

  if (authMode === "cloud" && (!auth || auth.status === "loading")) {
    return (
      <Shell title="Invite people">
        <p className="auth-text" role="status">
          Checking whether you're signed in.
        </p>
      </Shell>
    );
  }
  if (!canInvite(viewer)) {
    return (
      <Shell title="Invite people">
        <p className="auth-text">Only curators and admins can invite people.</p>
        {authMode === "cloud" && auth?.status !== "signed-in" ? (
          <Link to="/sign-in" className="ed-link">
            Sign in
          </Link>
        ) : (
          <Link to="/" className="ed-link">
            Back to everyone
          </Link>
        )}
      </Shell>
    );
  }
  return (
    <Inviting actor={viewer as Actor} send={account ? (email) => account.sendInvite(email, welcomeUrl()) : null} />
  );
}

type Send = ((email: string) => Promise<string | null>) | null;

const blank = () => ({
  email: "",
  displayName: "",
  role: "",
  office: "",
  startYear: String(new Date().getFullYear()),
  capabilities: [] as CapabilityId[],
});

function Inviting({ actor, send }: { actor: Actor; send: Send }) {
  const [form, setForm] = useState(blank);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [invites, setInvites] = useState<Invite[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const officesId = useId();

  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((n) => n + 1), []);
  useEffect(() => {
    let cancelled = false;
    getRepository()
      .listInvites(actor)
      .then((list) => {
        if (cancelled) return;
        setInvites(list);
        setLoadFailed(false);
      })
      .catch(() => !cancelled && setLoadFailed(true));
    return () => {
      cancelled = true;
    };
  }, [actor, version]);

  const set = <K extends keyof ReturnType<typeof blank>>(k: K, v: ReturnType<typeof blank>[K]) =>
    setForm((f) => ({ ...f, [k]: v }));
  const toggle = (id: CapabilityId) =>
    set(
      "capabilities",
      form.capabilities.includes(id) ? form.capabilities.filter((c) => c !== id) : [...form.capabilities, id],
    );

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setDone(null);
    const parsed = InviteInput.safeParse({ ...form, startYear: Number(form.startYear) });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      setError(issue.path[0] === "startYear" ? "Add the year they started at Slalom." : issue.message);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const invite = await getRepository().invitePerson(parsed.data, actor);
      const problem = send ? await send(invite.email) : null;
      setForm(blank());
      if (problem) setError(`The invite is saved, but the email didn't send. ${problem} Use Send again below.`);
      else setDone(send ? `Invite sent to ${invite.email}.` : `Invite saved for ${invite.displayName}.`);
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell title="Invite people" wide>
      <p className="auth-text">
        {send
          ? "They get an email with a link to sign in and choose a password. Their panel stays hidden until a curator publishes it."
          : "This build doesn't send email. Invites are saved in this browser only."}
      </p>
      <form className="auth-form" onSubmit={submit} noValidate>
        <Problem text={error} />
        {done && (
          <p className="drawer-banner" role="status">
            {done}
          </p>
        )}
        <div className="invite-grid">
          <Field
            label="Name"
            type="text"
            value={form.displayName}
            onChange={(v) => set("displayName", v)}
            autoComplete="off"
          />
          <Field label="Email" type="email" value={form.email} onChange={(v) => set("email", v)} autoComplete="off" />
          <Field label="Job title" type="text" value={form.role} onChange={(v) => set("role", v)} autoComplete="off" />
          <Field
            label="Office"
            type="text"
            value={form.office}
            onChange={(v) => set("office", v)}
            autoComplete="off"
            list={officesId}
          />
          <Field
            label="Year they started at Slalom"
            type="text"
            inputMode="numeric"
            value={form.startYear}
            onChange={(v) => set("startYear", v.replace(/\D/g, "").slice(0, 4))}
            autoComplete="off"
          />
        </div>
        <datalist id={officesId}>
          {OFFICES.map((o) => (
            <option key={o} value={o} />
          ))}
        </datalist>
        <fieldset className="ed-fieldset">
          <legend className="ed-label px-1">What they do</legend>
          <div className="invite-caps">
            {CAPABILITIES.map((c) => (
              <label key={c.id} className="ed-check">
                <input type="checkbox" checked={form.capabilities.includes(c.id)} onChange={() => toggle(c.id)} />
                {c.label}
              </label>
            ))}
          </div>
          <p className="drawer-hint">
            They can change their name, title, office and year later. Only an admin can change this list.
          </p>
        </fieldset>
        <button type="submit" className="ed-btn is-primary" disabled={busy}>
          {busy ? "Sending" : send ? "Send invite" : "Save invite"}
        </button>
      </form>

      <h2 className="ed-h mt-4">Invites</h2>
      {loadFailed ? (
        <p className="drawer-error" role="alert">
          The invites didn't load.{" "}
          <button type="button" className="ed-link" onClick={refresh}>
            Try again
          </button>
        </p>
      ) : invites === null ? (
        <p className="ed-dim" role="status">
          Loading invites.
        </p>
      ) : invites.length === 0 ? (
        <p className="ed-dim">Nobody yet.</p>
      ) : (
        <ul className="invite-list">
          {invites.map((v) => (
            <InviteRow key={v.id} invite={v} actor={actor} send={send} onChange={refresh} />
          ))}
        </ul>
      )}
    </Shell>
  );
}

function InviteRow({
  invite,
  actor,
  send,
  onChange,
}: {
  invite: Invite;
  actor: Actor;
  send: Send;
  onChange: () => void;
}) {
  const [note, setNote] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const again = async () => {
    if (!send) return;
    setBusy(true);
    const problem = await send(invite.email);
    setBusy(false);
    setNote(problem ?? "Sent again.");
  };
  const cancel = async () => {
    setBusy(true);
    try {
      await getRepository().cancelInvite(invite.id, actor);
      onChange();
    } catch (err) {
      setNote(err instanceof Error ? err.message : "That didn't work.");
      setBusy(false);
      setConfirming(false);
    }
  };

  return (
    <li className="invite-row">
      <div className="min-w-0">
        <p className="font-semibold">
          {invite.claimedAt ? <Link to={`/people/${invite.slug}`}>{invite.displayName}</Link> : invite.displayName}
        </p>
        <p className="ed-dim break-all">{invite.email}</p>
      </div>
      <div className="invite-actions">
        <span className="ed-dim">
          {invite.claimedAt ? `Joined ${day(invite.claimedAt)}` : `Invited ${day(invite.createdAt)}`}
        </span>
        {!invite.claimedAt &&
          (confirming ? (
            <>
              <span className="ed-dim">Cancel this invite?</span>
              <button type="button" className="ed-danger" disabled={busy} onClick={cancel}>
                Yes, cancel
              </button>
              <button type="button" className="ed-link" disabled={busy} onClick={() => setConfirming(false)}>
                Keep it
              </button>
            </>
          ) : (
            <>
              {send && (
                <button type="button" className="ed-link" disabled={busy} onClick={again}>
                  Send again
                </button>
              )}
              <button type="button" className="ed-link" disabled={busy} onClick={() => setConfirming(true)}>
                Cancel
              </button>
            </>
          ))}
      </div>
      {note && (
        <p className="ed-dim invite-note" role="status">
          {note}
        </p>
      )}
    </li>
  );
}
