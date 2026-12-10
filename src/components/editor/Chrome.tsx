import { useId, useState } from "react";
import { Link } from "react-router";
import { authMode, isSignedIn, useViewer } from "@/lib/auth";
import type { PanelData } from "@/components/floor/data";
import { useFloorNav } from "@/components/floor/context";
import { useEditor } from "./EditorContext";
import { FileButton } from "./Inspector";
import { reviewSummary } from "@/lib/review";

/** Long labels for wide screens, short ones where the corner is tight. */
const PENDING: Record<string, [string, string]> = {
  draft: ["Not live yet", "Not live"],
  in_review: ["Waiting for a curator", "In review"],
  changes_requested: ["Changes requested", "See notes"],
  taken_down: ["Taken down", "Down"],
};

/** Next to "Edit my space" when what you see isn't what visitors see. */
function Pending({ pending }: { pending: NonNullable<PanelData["pending"]> }) {
  return (
    <span className="frame-meta ed-pending" data-testid="not-live">
      <span className="ed-pending-long">{(PENDING[pending.state] ?? PENDING.draft)[0]}</span>
      <span className="ed-pending-short">{(PENDING[pending.state] ?? PENDING.draft)[1]}</span>
      <span className="sr-only">
        {pending.live ? ". Visitors see your last published version." : ". Visitors can't see your panel yet."}
      </span>
    </span>
  );
}

/** Top right, when nobody is editing: a way into your own space, or a review for curators. */
export function EditEntry({ current }: { current?: PanelData }) {
  const ed = useEditor();
  const nav = useFloorNav();
  const { viewer, auth } = useViewer();
  if (!isSignedIn(viewer)) {
    // Visitors on a site with sign-in get a quiet way in. Signed in with no invite: nothing to edit.
    if (authMode !== "cloud" || auth?.status !== "signed-out") return null;
    return (
      <Link to="/sign-in" className="frame-btn frame-pill">
        Sign in
      </Link>
    );
  }
  const mine = current && ed.canEdit(current.person.id);
  if (current && ed.pendingReviews.includes(current.person.id)) {
    return (
      <button type="button" className="frame-btn frame-pill is-solid" onClick={() => ed.startReview(current)}>
        Review changes
      </button>
    );
  }
  if (mine) {
    return (
      <>
        {current.pending && <Pending pending={current.pending} />}
        <button type="button" className="frame-btn frame-pill is-solid" onClick={() => ed.start(current)}>
          Edit my space
        </button>
      </>
    );
  }
  if (!nav.canReach(viewer.personId)) return null;
  return (
    <button type="button" className="frame-btn frame-pill" onClick={() => nav.goToPerson(viewer.personId)}>
      My space
    </button>
  );
}

/** Top right, while editing or previewing. Replaces the usual frame controls. */
export function EditorBar() {
  const ed = useEditor();
  if (ed.mode === "preview") {
    return (
      <>
        <span className="frame-meta frame-dim">How visitors will see it</span>
        <button type="button" className="frame-btn frame-pill is-solid" onClick={() => ed.setMode("edit")}>
          Back to editing
        </button>
      </>
    );
  }
  if (ed.mode === "review")
    return <span className="frame-meta">Reviewing a draft. Visitors still see the published panel.</span>;
  const s = ed.status;
  const inReview = ed.data?.space.state === "in_review";
  // Publish when nothing needs a curator. Otherwise say why it goes to one.
  const direct = ed.reasons !== null && ed.reasons.length === 0;
  const why = ed.reasons ? reviewSummary(ed.reasons) : null;
  return (
    <>
      <span
        className={`frame-meta ed-status is-${s.kind}`}
        role={s.kind === "error" || s.kind === "invalid" ? "alert" : "status"}
        data-testid="save-status"
      >
        {s.kind === "saving" ? "Saving" : (s.message ?? "Editing your space")}
      </span>
      <button type="button" className="frame-btn frame-pill" onClick={() => ed.setMode("preview")}>
        See it as a visitor
      </button>
      <button
        type="button"
        className="frame-btn frame-pill ed-theme-btn"
        aria-pressed={ed.selected === "theme"}
        onClick={() => ed.select(ed.selected === "theme" ? null : "theme")}
      >
        Theme
      </button>
      {why && (
        <span className="frame-meta frame-dim ed-why" id="ed-why">
          {why}
        </span>
      )}
      <button
        type="button"
        className="frame-btn frame-pill is-solid"
        onClick={() => ed.submit()}
        disabled={s.kind === "invalid" || s.kind === "saving" || ed.reasons === null}
        aria-describedby={why ? "ed-why" : undefined}
        data-testid="send"
      >
        {direct ? "Publish" : inReview ? "Send again" : "Send for review"}
      </button>
      <button type="button" className="frame-btn frame-pill" onClick={ed.close}>
        Done
      </button>
    </>
  );
}

const ADDS = [
  ["statement", "Statement"],
  ["whyHere", "Why here"],
  ["askMe", "Ask me about"],
  ["currently", "Currently"],
  ["elsewhere", "Links"],
] as const;

/** Bottom of the screen while editing: everything you can add. */
export function AddTray() {
  const ed = useEditor();
  const full = (ed.data?.space.blocks.length ?? 0) >= 40;
  return (
    <div className="edit-tray" role="toolbar" aria-label="Add a block">
      <span className="frame-meta frame-dim">Add</span>
      <FileButton label="Photos" multiple className="frame-btn frame-pill is-solid" onFiles={(f) => ed.addImages(f)} />
      <button type="button" className="frame-btn frame-pill" disabled={full} onClick={() => ed.select("new-work")}>
        Project
      </button>
      {ADDS.map(([t, label]) => (
        <button key={t} type="button" className="frame-btn frame-pill" disabled={full} onClick={() => ed.addBlock(t)}>
          {label}
        </button>
      ))}
      <span className="frame-meta frame-dim hidden xl:inline">or drop images on your panel</span>
      <span className="tray-gap" aria-hidden />
      <button
        type="button"
        className="frame-btn frame-pill"
        disabled={!ed.canUndo}
        onClick={ed.undo}
        aria-keyshortcuts="Meta+Z Control+Z"
      >
        Undo
      </button>
      <button
        type="button"
        className="frame-btn frame-pill"
        disabled={!ed.canRedo}
        onClick={ed.redo}
        aria-keyshortcuts="Meta+Shift+Z Control+Shift+Z"
      >
        Redo
      </button>
    </div>
  );
}

/** The drawer a curator sees: publish, or send it back with a note. */
export function ReviewDrawer() {
  const ed = useEditor();
  const [note, setNote] = useState("");
  const [asking, setAsking] = useState(false);
  const id = useId();
  if (!ed.data) return null;
  const name = ed.data.person.displayName;
  return (
    <aside className="drawer" aria-label={`Review ${name}'s changes`}>
      <div className="drawer-body flex flex-col gap-4">
        <h2 className="ed-h">{name} sent changes</h2>
        <p className="drawer-hint">
          This is their draft. Check the images have descriptions and the projects say who can see them. Publishing
          replaces what visitors see now.
        </p>
        {ed.issues.length > 0 && (
          <ul className="drawer-error" role="alert">
            {ed.issues.map((i, n) => (
              <li key={n}>{i.message}</li>
            ))}
          </ul>
        )}
        {ed.notice && (
          <p className="drawer-error" role="alert">
            {ed.notice}
          </p>
        )}
        {asking ? (
          <div className="ed-field">
            <label htmlFor={id}>What should {name.split(" ")[0]} change?</label>
            <textarea id={id} rows={5} value={note} onChange={(e) => setNote(e.target.value)} />
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                className="ed-btn is-primary"
                disabled={!note.trim()}
                onClick={() => ed.requestChanges(note.trim())}
              >
                Send notes
              </button>
              <button type="button" className="ed-btn" onClick={() => setAsking(false)}>
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button type="button" className="ed-btn is-primary" onClick={() => ed.publish()}>
              Publish
            </button>
            <button type="button" className="ed-btn" onClick={() => setAsking(true)}>
              Request changes
            </button>
            <button type="button" className="ed-btn" onClick={ed.close}>
              Close
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
